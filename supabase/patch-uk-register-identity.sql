-- Выполнить в Supabase SQL Editor, если после register_uk_account вход по email/паролю не работает.
-- Обновляет provider_id у email-identity (без изменения таблиц).

UPDATE auth.identities i
SET provider_id = lower(u.email),
    identity_data = jsonb_build_object(
      'sub', u.id::text,
      'email', lower(u.email),
      'email_verified', true
    ),
    updated_at = now()
FROM auth.users u
WHERE i.user_id = u.id
  AND i.provider = 'email'
  AND i.provider_id <> lower(u.email);