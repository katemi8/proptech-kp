-- =============================================================================
-- PropTech КП: схема, RLS, RPC и seed для Supabase SQL Editor
-- Запустите целиком в SQL Editor проекта. Скрипт идемпотентен.
-- Тестовые доступы после выполнения:
--   УК:     uk@sosna.ru / 123456
--   Житель: +7 (999) 123-45-67 / 123456
--   Инвайт: SOSNA-2026
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  invite_code text NOT NULL UNIQUE,
  uk_contacts text NOT NULL,
  uk_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.uk_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  secret_word_hash_or_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.whitelist_residents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id uuid NOT NULL REFERENCES public.settlements (id) ON DELETE CASCADE,
  unit text NOT NULL,
  phone text NOT NULL,
  full_name text,
  is_activated boolean NOT NULL DEFAULT false,
  must_reactivate boolean NOT NULL DEFAULT false,
  resident_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (settlement_id, phone)
);

ALTER TABLE public.whitelist_residents
  ADD COLUMN IF NOT EXISTS secret_word_hash_or_text text;

CREATE TABLE IF NOT EXISTS public.permanent_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id uuid NOT NULL REFERENCES public.settlements (id) ON DELETE CASCADE,
  unit text NOT NULL,
  resident_phone text NOT NULL,
  plate_number text NOT NULL,
  model_comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.guest_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id uuid NOT NULL REFERENCES public.settlements (id) ON DELETE CASCADE,
  unit text NOT NULL,
  resident_phone text NOT NULL,
  plate_number text,
  is_taxi_or_courier boolean NOT NULL DEFAULT false,
  visit_date date NOT NULL,
  comment text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'expired')),
  used_at timestamptz,
  override_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.news (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id uuid NOT NULL REFERENCES public.settlements (id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gate_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id uuid NOT NULL REFERENCES public.settlements (id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('Спецтранспорт', 'Звонок жителя', 'Сбой')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id uuid NOT NULL REFERENCES public.settlements (id) ON DELETE CASCADE,
  unit text NOT NULL,
  resident_phone text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  photo_base64_or_url text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'done')),
  uk_comment text,
  uk_photo_base64_or_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_whitelist_phone ON public.whitelist_residents (phone);
CREATE INDEX IF NOT EXISTS idx_whitelist_settlement ON public.whitelist_residents (settlement_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_settlement ON public.permanent_vehicles (settlement_id);
CREATE INDEX IF NOT EXISTS idx_passes_settlement_date ON public.guest_passes (settlement_id, visit_date);
CREATE INDEX IF NOT EXISTS idx_news_settlement ON public.news (settlement_id);
CREATE INDEX IF NOT EXISTS idx_tickets_settlement ON public.tickets (settlement_id);
CREATE INDEX IF NOT EXISTS idx_gate_overrides_settlement ON public.gate_overrides (settlement_id);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.normalize_phone(p_phone text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  digits text;
BEGIN
  digits := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  IF length(digits) = 11 AND left(digits, 1) IN ('7', '8') THEN
    RETURN '+7' || substr(digits, 2);
  END IF;
  IF length(digits) = 10 AND left(digits, 1) = '9' THEN
    RETURN '+7' || digits;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.resident_auth_email(p_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 'r' || regexp_replace(public.normalize_phone(p_phone), '\D', '', 'g') || '@resident.proptech.local';
$$;

CREATE OR REPLACE FUNCTION public.is_uk_of(p_settlement_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.settlements s
    WHERE s.id = p_settlement_id
      AND s.uk_user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_resident_of(p_settlement_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.whitelist_residents w
    WHERE w.settlement_id = p_settlement_id
      AND w.resident_user_id = auth.uid()
      AND w.is_activated = true
  );
$$;

CREATE OR REPLACE FUNCTION public.current_resident_phone()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT w.phone
  FROM public.whitelist_residents w
  WHERE w.resident_user_id = auth.uid()
    AND w.is_activated = true
  LIMIT 1;
$$;

-- Internal: create or update a confirmed email user (SQL Editor / seed / RPC).
DROP FUNCTION IF EXISTS public._ensure_auth_user(uuid, text, text);
CREATE OR REPLACE FUNCTION public._ensure_auth_user(
  p_id uuid,
  p_email text,
  p_password text,
  p_reset_password boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_id uuid;
  v_email text := lower(trim(p_email));
BEGIN
  SELECT id INTO v_id FROM auth.users WHERE email = v_email LIMIT 1;

  IF v_id IS NULL THEN
    v_id := coalesce(p_id, gen_random_uuid());
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      is_sso_user,
      is_anonymous
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_id,
      'authenticated',
      'authenticated',
      v_email,
      extensions.crypt(p_password, extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{}'::jsonb,
      now(),
      now(),
      '',
      '',
      '',
      '',
      false,
      false
    );
  ELSIF p_reset_password THEN
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
        email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = v_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.identities i
    WHERE i.user_id = v_id AND i.provider = 'email'
  ) THEN
    BEGIN
      INSERT INTO auth.identities (
        id,
        user_id,
        identity_data,
        provider,
        provider_id,
        last_sign_in_at,
        created_at,
        updated_at
      ) VALUES (
        gen_random_uuid(),
        v_id,
        jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
        'email',
        v_email,
        now(),
        now(),
        now()
      );
    EXCEPTION WHEN unique_violation THEN
      NULL;
    END;
  END IF;

  RETURN v_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- Public RPCs for GitHub Pages (anon key only)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_settlement_by_invite(p_invite text)
RETURNS TABLE (
  id uuid,
  name text,
  invite_code text,
  uk_contacts text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.name, s.invite_code, s.uk_contacts
  FROM public.settlements s
  WHERE upper(s.invite_code) = upper(trim(p_invite))
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.check_whitelist_for_invite(p_invite text, p_phone text)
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
  SELECT * INTO v_settlement
  FROM public.settlements
  WHERE upper(invite_code) = upper(trim(p_invite))
  LIMIT 1;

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

CREATE OR REPLACE FUNCTION public.register_uk_account(
  p_email text,
  p_password text,
  p_secret_word text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_email text := lower(trim(p_email));
  v_id uuid;
BEGIN
  IF v_email IS NULL OR v_email !~* '^[^@]+@[^@]+\.[^@]+$' THEN
    RAISE EXCEPTION 'Укажите корректный email';
  END IF;
  IF v_email LIKE '%@resident.proptech.local' THEN
    RAISE EXCEPTION 'Этот email зарезервирован';
  END IF;
  IF length(coalesce(p_password, '')) < 6 THEN
    RAISE EXCEPTION 'Пароль должен быть не короче 6 символов';
  END IF;
  IF length(trim(coalesce(p_secret_word, ''))) < 3 THEN
    RAISE EXCEPTION 'Кодовое слово должно быть не короче 3 символов';
  END IF;
  IF EXISTS (SELECT 1 FROM public.uk_profiles WHERE email = v_email) THEN
    RAISE EXCEPTION 'Аккаунт УК с этим email уже существует';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE email = v_email) THEN
    RAISE EXCEPTION 'Пользователь с этим email уже существует';
  END IF;

  v_id := public._ensure_auth_user(gen_random_uuid(), v_email, p_password, false);

  INSERT INTO public.uk_profiles (id, email, secret_word_hash_or_text)
  VALUES (v_id, v_email, extensions.crypt(trim(p_secret_word), extensions.gen_salt('bf')))
  ON CONFLICT (id) DO UPDATE
    SET email = excluded.email,
        secret_word_hash_or_text = excluded.secret_word_hash_or_text;

  RETURN jsonb_build_object('ok', true, 'user_id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.recover_uk_account(
  p_email text,
  p_secret_word text,
  p_new_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_email text := lower(trim(p_email));
  v_profile public.uk_profiles%ROWTYPE;
BEGIN
  IF length(coalesce(p_new_password, '')) < 6 THEN
    RAISE EXCEPTION 'Пароль должен быть не короче 6 символов';
  END IF;

  SELECT * INTO v_profile FROM public.uk_profiles WHERE email = v_email LIMIT 1;
  IF v_profile.id IS NULL
     OR v_profile.secret_word_hash_or_text <> extensions.crypt(trim(p_secret_word), v_profile.secret_word_hash_or_text) THEN
    RAISE EXCEPTION 'Неверный email или кодовое слово';
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_profile.id;

  RETURN jsonb_build_object('ok', true);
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
    'settlement_id', v_settlement.id,
    'existing_account', false
  );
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

CREATE OR REPLACE FUNCTION public.get_my_resident_settlements()
RETURNS TABLE (
  settlement_id uuid,
  settlement_name text,
  uk_contacts text,
  unit text,
  full_name text,
  phone text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.name, s.uk_contacts, w.unit, w.full_name, w.phone
  FROM public.whitelist_residents w
  JOIN public.settlements s ON s.id = w.settlement_id
  WHERE w.resident_user_id = auth.uid()
    AND w.is_activated = true
  ORDER BY s.name;
$$;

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

CREATE OR REPLACE FUNCTION public.get_my_uk_settlements()
RETURNS TABLE (
  settlement_id uuid,
  settlement_name text,
  uk_contacts text,
  invite_code text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.name, s.uk_contacts, s.invite_code
  FROM public.settlements s
  WHERE s.uk_user_id = auth.uid()
  ORDER BY s.name;
$$;

CREATE OR REPLACE FUNCTION public.delete_uk_settlement(p_settlement_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_count int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Нужна сессия УК';
  END IF;

  SELECT COUNT(*)::int INTO v_count
  FROM public.settlements
  WHERE uk_user_id = v_uid;

  IF v_count <= 1 THEN
    RAISE EXCEPTION 'Нельзя удалить единственное сообщество';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.settlements
    WHERE id = p_settlement_id AND uk_user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Недостаточно прав или сообщество не найдено';
  END IF;

  DELETE FROM public.settlements WHERE id = p_settlement_id AND uk_user_id = v_uid;
END;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uk_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whitelist_residents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permanent_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guest_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS settlements_select ON public.settlements;
CREATE POLICY settlements_select ON public.settlements
  FOR SELECT TO authenticated
  USING (uk_user_id = auth.uid() OR public.is_resident_of(id));

DROP POLICY IF EXISTS settlements_insert ON public.settlements;
CREATE POLICY settlements_insert ON public.settlements
  FOR INSERT TO authenticated
  WITH CHECK (uk_user_id = auth.uid());

DROP POLICY IF EXISTS settlements_update ON public.settlements;
CREATE POLICY settlements_update ON public.settlements
  FOR UPDATE TO authenticated
  USING (uk_user_id = auth.uid())
  WITH CHECK (uk_user_id = auth.uid());

DROP POLICY IF EXISTS settlements_delete ON public.settlements;
CREATE POLICY settlements_delete ON public.settlements
  FOR DELETE TO authenticated
  USING (uk_user_id = auth.uid());

DROP POLICY IF EXISTS uk_profiles_own ON public.uk_profiles;
CREATE POLICY uk_profiles_own ON public.uk_profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS whitelist_select ON public.whitelist_residents;
CREATE POLICY whitelist_select ON public.whitelist_residents
  FOR SELECT TO authenticated
  USING (
    public.is_uk_of(settlement_id)
    OR resident_user_id = auth.uid()
  );

DROP POLICY IF EXISTS whitelist_uk_write ON public.whitelist_residents;
CREATE POLICY whitelist_uk_write ON public.whitelist_residents
  FOR ALL TO authenticated
  USING (public.is_uk_of(settlement_id))
  WITH CHECK (public.is_uk_of(settlement_id));

DROP POLICY IF EXISTS vehicles_select ON public.permanent_vehicles;
CREATE POLICY vehicles_select ON public.permanent_vehicles
  FOR SELECT TO authenticated
  USING (
    public.is_uk_of(settlement_id)
    OR (public.is_resident_of(settlement_id) AND resident_phone = public.current_resident_phone())
  );

DROP POLICY IF EXISTS vehicles_resident_write ON public.permanent_vehicles;
CREATE POLICY vehicles_resident_write ON public.permanent_vehicles
  FOR ALL TO authenticated
  USING (
    public.is_resident_of(settlement_id) AND resident_phone = public.current_resident_phone()
  )
  WITH CHECK (
    public.is_resident_of(settlement_id) AND resident_phone = public.current_resident_phone()
  );

DROP POLICY IF EXISTS vehicles_uk_write ON public.permanent_vehicles;
CREATE POLICY vehicles_uk_write ON public.permanent_vehicles
  FOR ALL TO authenticated
  USING (public.is_uk_of(settlement_id))
  WITH CHECK (public.is_uk_of(settlement_id));

DROP POLICY IF EXISTS passes_select ON public.guest_passes;
CREATE POLICY passes_select ON public.guest_passes
  FOR SELECT TO authenticated
  USING (
    public.is_uk_of(settlement_id)
    OR (public.is_resident_of(settlement_id) AND resident_phone = public.current_resident_phone())
  );

DROP POLICY IF EXISTS passes_resident_write ON public.guest_passes;
CREATE POLICY passes_resident_write ON public.guest_passes
  FOR ALL TO authenticated
  USING (
    public.is_resident_of(settlement_id) AND resident_phone = public.current_resident_phone()
  )
  WITH CHECK (
    public.is_resident_of(settlement_id) AND resident_phone = public.current_resident_phone()
  );

DROP POLICY IF EXISTS passes_uk_write ON public.guest_passes;
CREATE POLICY passes_uk_write ON public.guest_passes
  FOR ALL TO authenticated
  USING (public.is_uk_of(settlement_id))
  WITH CHECK (public.is_uk_of(settlement_id));

DROP POLICY IF EXISTS news_select ON public.news;
CREATE POLICY news_select ON public.news
  FOR SELECT TO authenticated
  USING (public.is_uk_of(settlement_id) OR public.is_resident_of(settlement_id));

DROP POLICY IF EXISTS news_uk_write ON public.news;
CREATE POLICY news_uk_write ON public.news
  FOR ALL TO authenticated
  USING (public.is_uk_of(settlement_id))
  WITH CHECK (public.is_uk_of(settlement_id));

DROP POLICY IF EXISTS tickets_select ON public.tickets;
CREATE POLICY tickets_select ON public.tickets
  FOR SELECT TO authenticated
  USING (
    public.is_uk_of(settlement_id)
    OR (public.is_resident_of(settlement_id) AND resident_phone = public.current_resident_phone())
  );

DROP POLICY IF EXISTS tickets_resident_write ON public.tickets;
CREATE POLICY tickets_resident_write ON public.tickets
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_resident_of(settlement_id) AND resident_phone = public.current_resident_phone()
  );

DROP POLICY IF EXISTS tickets_uk_update ON public.tickets;
CREATE POLICY tickets_uk_update ON public.tickets
  FOR UPDATE TO authenticated
  USING (public.is_uk_of(settlement_id))
  WITH CHECK (public.is_uk_of(settlement_id));

DROP POLICY IF EXISTS tickets_resident_rate ON public.tickets;
CREATE POLICY tickets_resident_rate ON public.tickets
  FOR UPDATE TO authenticated
  USING (
    public.is_resident_of(settlement_id)
    AND resident_phone = public.current_resident_phone()
    AND status = 'done'
    AND rating IS NULL
  )
  WITH CHECK (
    public.is_resident_of(settlement_id)
    AND resident_phone = public.current_resident_phone()
    AND status = 'done'
  );

DROP POLICY IF EXISTS gate_overrides_uk ON public.gate_overrides;
CREATE POLICY gate_overrides_uk ON public.gate_overrides
  FOR ALL TO authenticated
  USING (public.is_uk_of(settlement_id))
  WITH CHECK (public.is_uk_of(settlement_id));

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
  RETURN jsonb_build_object(
    'ok', true,
    'user_id', v_user_id,
    'settlement_id', v_settlement.id,
    'existing_account', false
  );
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

-- -----------------------------------------------------------------------------
-- Grants
-- -----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public._ensure_auth_user(uuid, text, text, boolean) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_settlement_by_invite(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_settlement_by_id(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_whitelist_for_invite(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_whitelist_for_settlement(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_resident_settlements(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_uk_account(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recover_uk_account(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_resident_account(text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_resident_for_settlement(uuid, text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recover_resident_account(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_resident_memberships() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_resident_settlements() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_uk_settlements() TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_uk_settlement(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.normalize_phone(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_uk_of(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_resident_of(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_resident_phone() TO authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_guest_passes(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_resident_password(uuid) TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.settlements TO authenticated;
GRANT SELECT ON public.uk_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whitelist_residents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.permanent_vehicles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.guest_passes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.news TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.tickets TO authenticated;
GRANT SELECT, INSERT ON public.gate_overrides TO authenticated;

-- -----------------------------------------------------------------------------
-- Seed: КП «Сосновый берег» + второй посёлок для проверки выбора при входе
-- -----------------------------------------------------------------------------

DO $$
DECLARE
  v_uk_id uuid := '22222222-2222-4222-8222-222222222222';
  v_resident_id uuid := '33333333-3333-4333-8333-333333333333';
  v_sosna uuid := '11111111-1111-4111-8111-111111111111';
  v_les uuid := '44444444-4444-4444-8444-444444444444';
BEGIN
  v_uk_id := public._ensure_auth_user(v_uk_id, 'uk@sosna.ru', '123456', true);
  v_resident_id := public._ensure_auth_user(v_resident_id, 'r79991234567@resident.proptech.local', '123456', true);

  INSERT INTO public.uk_profiles (id, email, secret_word_hash_or_text)
  VALUES (v_uk_id, 'uk@sosna.ru', extensions.crypt('СОСНА', extensions.gen_salt('bf')))
  ON CONFLICT (id) DO UPDATE
    SET email = excluded.email,
        secret_word_hash_or_text = excluded.secret_word_hash_or_text;

  INSERT INTO public.settlements (id, name, invite_code, uk_contacts, uk_user_id)
  VALUES (v_sosna, 'Сосновый берег', 'SOSNA-2026', '+7 (495) 000-11-22', v_uk_id)
  ON CONFLICT (id) DO UPDATE
    SET name = excluded.name,
        invite_code = excluded.invite_code,
        uk_contacts = excluded.uk_contacts,
        uk_user_id = excluded.uk_user_id;

  INSERT INTO public.settlements (id, name, invite_code, uk_contacts, uk_user_id)
  VALUES (v_les, 'Лесные дали', 'LES-2026', '+7 (495) 000-33-44', v_uk_id)
  ON CONFLICT (id) DO UPDATE
    SET name = excluded.name,
        invite_code = excluded.invite_code,
        uk_contacts = excluded.uk_contacts,
        uk_user_id = excluded.uk_user_id;

  INSERT INTO public.whitelist_residents (settlement_id, unit, phone, full_name, is_activated, resident_user_id)
  VALUES
    (v_sosna, '42', '+79991234567', 'Иван Соснов', true, v_resident_id),
    (v_sosna, '15', '+79997654321', 'Мария Берёзкина', false, NULL),
    (v_les, '7', '+79991234567', 'Иван Соснов', true, v_resident_id)
  ON CONFLICT (settlement_id, phone) DO UPDATE
    SET unit = excluded.unit,
        full_name = excluded.full_name,
        is_activated = excluded.is_activated,
        resident_user_id = excluded.resident_user_id;

  DELETE FROM public.permanent_vehicles WHERE settlement_id = v_sosna;
  INSERT INTO public.permanent_vehicles (settlement_id, unit, resident_phone, plate_number, model_comment)
  VALUES
    (v_sosna, '42', '+79991234567', 'А123ВС777', 'Серый кроссовер'),
    (v_sosna, '42', '+79991234567', 'К555ОР777', 'Белый седан');

  DELETE FROM public.guest_passes WHERE settlement_id = v_sosna;
  INSERT INTO public.guest_passes (settlement_id, unit, resident_phone, plate_number, is_taxi_or_courier, visit_date, comment, status)
  VALUES
    (v_sosna, '42', '+79991234567', 'М777ТН799', false, CURRENT_DATE, 'Гости на ужин', 'active'),
    (v_sosna, '42', '+79991234567', NULL, true, CURRENT_DATE, 'Курьер без номера', 'active');

  DELETE FROM public.news WHERE settlement_id = v_sosna;
  INSERT INTO public.news (settlement_id, title, content, is_pinned)
  VALUES
    (v_sosna, 'Отключение воды 26 декабря', 'С 10:00 до 14:00 плановые работы на магистрали. Запас воды просьба сделать заранее.', true),
    (v_sosna, 'График вывоза ёлок', 'Ёлки принимаем у КПП с 8 по 15 января, с 9:00 до 18:00.', false);

  DELETE FROM public.tickets WHERE settlement_id = v_sosna;
  INSERT INTO public.tickets (settlement_id, unit, resident_phone, category, description, status, uk_comment)
  VALUES
    (v_sosna, '42', '+79991234567', 'Дороги', 'Яма у въезда на участок 42 после оттепели.', 'new', NULL),
    (v_sosna, '42', '+79991234567', 'Освещение', 'Не горит фонарь напротив участка.', 'in_progress', 'Электрик приедет завтра до 12:00.');
END;
$$;

-- -----------------------------------------------------------------------------
-- Seed: демо УК + демо-житель (только «Сосновый берег»)
-- -----------------------------------------------------------------------------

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
