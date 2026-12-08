-- Rollback of supabase/migrations/20270218000001_pos_module_lock_mens_shops.sql
-- (seen-remove-pos-mens-tailoring-task.md, phase 5 item 3).
--
-- Every men's tailoring shop gets back exactly the modules saved for it before the lock.
-- A men's shop that began after the lock gets the selling screen, as every shop had before.
-- The saved values are then cleared, so the lock can be applied again from a fresh reading.
DO $$
DECLARE
  v jsonb := public.app_pos_module_lock_revert();
BEGIN
  RAISE NOTICE 'restored: %, given back to shops that began after the lock: %', v->>'restored', v->>'given_back_to_new_shops';
END $$;
