-- Регистрация жителя по телефону из whitelist (без invite / ?community).
-- Выполнить целиком в Supabase → SQL → New query → Run.

ALTER TABLE public.whitelist_residents
  ADD COLUMN IF NOT EXISTS secret_word_hash_or_text text;

DROP FUNCTION IF EXISTS public.lookup_resident_settlements(text);

CREATE OR REPLACE FUNCTION public.lookup_resident_settlements(p_phone text)
RETURNS TABLE (
  settlement_id uuid,
  settlement_name text,
  uk_contacts text,
  is_activated boolean,
  must_reactivate boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id,
    s.name,
    s.uk_contacts,
    w.is_activated,
    coalesce(w.must_reactivate, false)
  FROM public.whitelist_residents w
  JOIN public.settlements s ON s.id = w.settlement_id
  WHERE w.phone = public.normalize_phone(p_phone)
  ORDER BY s.name;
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

DROP FUNCTION IF EXISTS public.activate_resident_for_settlement(uuid, text, text, boolean);

CREATE OR REPLACE FUNCTION public.activate_resident_for_settlement(
  p_settlement_id uuid,
  p_phone text,
  p_password text,
  p_secret_word text,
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
  IF length(trim(coalesce(p_secret_word, ''))) < 3 THEN
    RAISE EXCEPTION 'Кодовое слово должно быть не короче 3 символов';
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
      resident_user_id = v_user_id,
      secret_word_hash_or_text = extensions.crypt(trim(p_secret_word), extensions.gen_salt('bf'))
  WHERE id = v_row.id;
  RETURN jsonb_build_object('ok', true, 'user_id', v_user_id, 'settlement_id', v_settlement.id, 'existing_account', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.recover_resident_account(
  p_phone text,
  p_secret_word text,
  p_new_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_phone text := public.normalize_phone(p_phone);
  v_row public.whitelist_residents%ROWTYPE;
  v_mismatch constant text :=
    'Неверный номер телефона или кодовое слово. Пожалуйста, обратитесь в вашу управляющую компанию для сброса пароля';
BEGIN
  IF length(coalesce(p_new_password, '')) < 6 THEN
    RAISE EXCEPTION 'Пароль должен быть не короче 6 символов';
  END IF;
  IF v_phone IS NULL THEN
    RAISE EXCEPTION '%', v_mismatch;
  END IF;
  SELECT * INTO v_row
  FROM public.whitelist_residents w
  WHERE w.phone = v_phone
    AND w.is_activated = true
    AND w.resident_user_id IS NOT NULL
    AND w.secret_word_hash_or_text IS NOT NULL
    AND w.secret_word_hash_or_text = extensions.crypt(trim(p_secret_word), w.secret_word_hash_or_text)
  ORDER BY w.created_at
  LIMIT 1;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION '%', v_mismatch;
  END IF;
  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_row.resident_user_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.lookup_resident_settlements(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_whitelist_for_settlement(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_resident_for_settlement(uuid, text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recover_resident_account(text, text, text) TO anon, authenticated;