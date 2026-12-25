-- Патч для уже развёрнутой БД (без изменения таблиц и RLS).
-- Нужен фронту: регистрация жителя по ?community=<uuid> или по телефону из whitelist,
-- без invite-кода. Выполнить целиком в Supabase → SQL → New query → Run.

CREATE OR REPLACE FUNCTION public.get_settlement_by_id(p_id uuid)
RETURNS TABLE (
  id uuid,
  name text,
  uk_contacts text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.name, s.uk_contacts
  FROM public.settlements s
  WHERE s.id = p_id
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.check_whitelist_for_settlement(p_settlement_id uuid, p_phone text)
RETURNS TABLE (
  found boolean,
  settlement_id uuid,
  settlement_name text,
  uk_contacts text,
  unit text,
  full_name text,
  is_activated boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone text := public.normalize_phone(p_phone);
  v_settlement public.settlements%ROWTYPE;
  v_row public.whitelist_residents%ROWTYPE;
BEGIN
  SELECT * INTO v_settlement FROM public.settlements WHERE id = p_settlement_id LIMIT 1;
  IF v_settlement.id IS NULL THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text, NULL::text, NULL::text, NULL::text, false;
    RETURN;
  END IF;
  IF v_phone IS NULL THEN
    RETURN QUERY SELECT false, v_settlement.id, v_settlement.name, v_settlement.uk_contacts, NULL::text, NULL::text, false;
    RETURN;
  END IF;
  SELECT * INTO v_row
  FROM public.whitelist_residents
  WHERE settlement_id = v_settlement.id AND phone = v_phone
  LIMIT 1;
  IF v_row.id IS NULL THEN
    RETURN QUERY SELECT false, v_settlement.id, v_settlement.name, v_settlement.uk_contacts, NULL::text, NULL::text, false;
    RETURN;
  END IF;
  RETURN QUERY SELECT true, v_settlement.id, v_settlement.name, v_settlement.uk_contacts, v_row.unit, v_row.full_name, v_row.is_activated;
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_resident_for_settlement(
  p_settlement_id uuid,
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
  SELECT * INTO v_settlement FROM public.settlements WHERE id = p_settlement_id LIMIT 1;
  IF v_settlement.id IS NULL THEN
    RAISE EXCEPTION 'Сообщество не найдено';
  END IF;
  SELECT * INTO v_row
  FROM public.whitelist_residents
  WHERE settlement_id = v_settlement.id AND phone = v_phone
  LIMIT 1;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Вас нет в списке жителей этого сообщества';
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
    'settlement_id', v_settlement.id,
    'existing_account', false
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_settlement_by_id(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_whitelist_for_settlement(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_resident_for_settlement(uuid, text, text, boolean) TO anon, authenticated;