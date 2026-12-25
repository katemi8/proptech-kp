-- Патч: кодовое слово жителя, регистрация/восстановление, демо УК + житель.
-- Выполнить целиком в Supabase → SQL → New query → Run.

ALTER TABLE public.whitelist_residents
  ADD COLUMN IF NOT EXISTS secret_word_hash_or_text text;

DROP FUNCTION IF EXISTS public.activate_resident_for_settlement(uuid, text, text, boolean);

-- Скопируйте из schema.sql функции activate_resident_for_settlement (5 аргументов)
-- и recover_resident_account, затем блок DO $$ ... $$ для демо-пользователей ниже.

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