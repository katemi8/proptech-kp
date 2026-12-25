-- Демо-житель для кнопки «Войти как житель» (только «Сосновый берег»).
-- Выполнить в Supabase SQL Editor.

DELETE FROM public.whitelist_residents
WHERE phone = '+79995554433'
  AND settlement_id <> '11111111-1111-4111-8111-111111111111';

INSERT INTO public.whitelist_residents (settlement_id, unit, phone, full_name, is_activated, resident_user_id)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  '15',
  '+79995554433',
  'Смирнова Елена Викторовна',
  false,
  NULL
)
ON CONFLICT (settlement_id, phone) DO NOTHING;