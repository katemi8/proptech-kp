-- Удаление сообществ УК: RPC (SECURITY DEFINER) + запасная RLS-политика на прямой DELETE.
-- Выполните в SQL Editor Supabase для уже развёрнутого проекта.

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

GRANT EXECUTE ON FUNCTION public.delete_uk_settlement(uuid) TO authenticated;

DROP POLICY IF EXISTS settlements_delete ON public.settlements;
CREATE POLICY settlements_delete ON public.settlements
  FOR DELETE TO authenticated
  USING (uk_user_id = auth.uid());