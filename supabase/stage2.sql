-- Stage 2 patch for an already initialized project.
-- Run in Supabase SQL Editor after schema.sql.

ALTER TABLE public.whitelist_residents
  ADD COLUMN IF NOT EXISTS must_reactivate boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.gate_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id uuid NOT NULL REFERENCES public.settlements (id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('Спецтранспорт', 'Звонок жителя', 'Сбой')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gate_overrides_settlement ON public.gate_overrides (settlement_id);

ALTER TABLE public.gate_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gate_overrides_uk ON public.gate_overrides;
CREATE POLICY gate_overrides_uk ON public.gate_overrides
  FOR ALL TO authenticated
  USING (public.is_uk_of(settlement_id))
  WITH CHECK (public.is_uk_of(settlement_id));

GRANT SELECT, INSERT ON public.gate_overrides TO authenticated;

CREATE OR REPLACE FUNCTION public.expire_stale_guest_passes(p_settlement_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT (public.is_uk_of(p_settlement_id) OR public.is_resident_of(p_settlement_id)) THEN
    RAISE EXCEPTION 'Недостаточно прав';
  END IF;

  UPDATE public.guest_passes
  SET status = 'expired'
  WHERE settlement_id = p_settlement_id
    AND status = 'active'
    AND visit_date < CURRENT_DATE;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_resident_password(p_whitelist_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.whitelist_residents%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.whitelist_residents WHERE id = p_whitelist_id;
  IF v_row.id IS NULL OR NOT public.is_uk_of(v_row.settlement_id) THEN
    RAISE EXCEPTION 'Недостаточно прав';
  END IF;

  UPDATE public.whitelist_residents
  SET is_activated = false,
      must_reactivate = true
  WHERE id = p_whitelist_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_resident_memberships()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text;
  v_phone text;
BEGIN
  SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
  IF v_email IS NULL OR v_email NOT LIKE 'r%@resident.proptech.local' THEN
    RETURN;
  END IF;

  v_phone := '+7' || substr(split_part(v_email, '@', 1), 3);

  UPDATE public.whitelist_residents
  SET resident_user_id = auth.uid(),
      is_activated = true
  WHERE phone = public.normalize_phone(v_phone)
    AND must_reactivate = false
    AND (resident_user_id IS NULL OR resident_user_id = auth.uid());
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_resident_account(
  p_invite text,
  p_phone text,
  p_password text,
  p_consent boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_phone text := public.normalize_phone(p_phone);
  v_settlement public.settlements%ROWTYPE;
  v_row public.whitelist_residents%ROWTYPE;
  v_user_id uuid;
  v_email text;
BEGIN
  IF p_consent IS NOT TRUE THEN
    RAISE EXCEPTION 'Нужно согласие на обработку персональных данных';
  END IF;
  IF length(coalesce(p_password, '')) < 6 THEN
    RAISE EXCEPTION 'Пароль должен быть не короче 6 символов';
  END IF;
  IF v_phone IS NULL THEN
    RAISE EXCEPTION 'Укажите корректный телефон';
  END IF;

  SELECT * INTO v_settlement
  FROM public.settlements
  WHERE upper(invite_code) = upper(trim(p_invite))
  LIMIT 1;

  IF v_settlement.id IS NULL THEN
    RAISE EXCEPTION 'Посёлок не найден';
  END IF;

  SELECT * INTO v_row
  FROM public.whitelist_residents
  WHERE settlement_id = v_settlement.id AND phone = v_phone
  LIMIT 1;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Вас нет в списке жителей этого посёлка';
  END IF;

  IF v_row.is_activated AND v_row.resident_user_id IS NOT NULL AND coalesce(v_row.must_reactivate, false) = false THEN
    RAISE EXCEPTION 'Аккаунт уже активирован. Войдите по телефону и паролю';
  END IF;

  v_email := public.resident_auth_email(v_phone);
  SELECT id INTO v_user_id FROM auth.users WHERE email = v_email LIMIT 1;

  IF v_user_id IS NULL THEN
    v_user_id := public._ensure_auth_user(gen_random_uuid(), v_email, p_password, false);
  ELSIF v_row.must_reactivate OR NOT v_row.is_activated THEN
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
        updated_at = now()
    WHERE id = v_user_id;
  ELSE
    RAISE EXCEPTION 'У этого телефона уже есть пароль. Войдите — участок привяжется автоматически';
  END IF;

  UPDATE public.whitelist_residents
  SET is_activated = true,
      must_reactivate = false,
      resident_user_id = v_user_id
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', v_user_id,
    'settlement_id', v_settlement.id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.expire_stale_guest_passes(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_resident_password(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_resident_memberships() TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_resident_account(text, text, text, boolean) TO anon, authenticated;
