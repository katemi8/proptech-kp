-- Патч: колонка кодового слова, RPC регистрации/восстановления жителя, демо УК + житель.
-- Выполнить целиком в Supabase → SQL → New query → Run.

ALTER TABLE public.whitelist_residents
  ADD COLUMN IF NOT EXISTS must_reactivate boolean NOT NULL DEFAULT false;

ALTER TABLE public.whitelist_residents
  ADD COLUMN IF NOT EXISTS secret_word_hash_or_text text;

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

GRANT EXECUTE ON FUNCTION public.activate_resident_for_settlement(uuid, text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recover_resident_account(text, text, text) TO anon, authenticated;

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

  v_phone := public.normalize_phone(
    '+' || regexp_replace(split_part(v_email, '@', 1), '\D', '', 'g')
  );
  IF v_phone IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.whitelist_residents w
  SET resident_user_id = auth.uid(),
      is_activated = true
  WHERE w.phone = v_phone
    AND coalesce(w.must_reactivate, false) = false
    AND (
      w.resident_user_id IS NULL
      OR w.resident_user_id = auth.uid()
      OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = w.resident_user_id)
    );
END;
$$;

DO $$
DECLARE
  v_uk_id uuid := '22222222-2222-4222-8222-222222222222';
  v_demo_resident_id uuid := '55555555-5555-4555-8555-555555555555';
  v_sosna uuid := '11111111-1111-4111-8111-111111111111';
BEGIN
  v_uk_id := public._ensure_auth_user(v_uk_id, 'uk@sosna.ru', '123456', true);

  INSERT INTO public.uk_profiles (id, email, secret_word_hash_or_text)
  VALUES (v_uk_id, 'uk@sosna.ru', extensions.crypt('СОСНА', extensions.gen_salt('bf')))
  ON CONFLICT (id) DO UPDATE
    SET email = excluded.email,
        secret_word_hash_or_text = excluded.secret_word_hash_or_text;

  INSERT INTO public.settlements (id, name, invite_code, uk_contacts, uk_user_id)
  VALUES (v_sosna, 'Сосновый берег', 'SOSNA-2026', '+7 (495) 000-11-22', v_uk_id)
  ON CONFLICT (id) DO UPDATE
    SET uk_user_id = excluded.uk_user_id,
        uk_contacts = excluded.uk_contacts;

  v_demo_resident_id := public._ensure_auth_user(
    v_demo_resident_id,
    'r79995554433@resident.proptech.local',
    '123456',
    true
  );

  DELETE FROM public.whitelist_residents
  WHERE phone = '+79995554433' AND settlement_id <> v_sosna;

  INSERT INTO public.whitelist_residents (
    settlement_id,
    unit,
    phone,
    full_name,
    is_activated,
    resident_user_id,
    secret_word_hash_or_text
  )
  VALUES (
    v_sosna,
    '15',
    '+79995554433',
    'Смирнова Елена Викторовна',
    true,
    v_demo_resident_id,
    extensions.crypt('Барсик', extensions.gen_salt('bf'))
  )
  ON CONFLICT (settlement_id, phone) DO UPDATE
    SET unit = excluded.unit,
        full_name = excluded.full_name,
        is_activated = true,
        must_reactivate = false,
        resident_user_id = excluded.resident_user_id,
        secret_word_hash_or_text = excluded.secret_word_hash_or_text;
END;
$$;