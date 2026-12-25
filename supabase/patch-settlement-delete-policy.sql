-- RLS: УК может удалять свои сообщества (каскад по FK).
DROP POLICY IF EXISTS settlements_delete ON public.settlements;
CREATE POLICY settlements_delete ON public.settlements
  FOR DELETE TO authenticated
  USING (uk_user_id = auth.uid());