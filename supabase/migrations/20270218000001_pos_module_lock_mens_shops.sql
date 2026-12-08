-- seen-remove-pos-mens-tailoring-task.md, phase 5 item 3: THE LOCK of the existing shops.
--
-- Every men's tailoring shop gets its modules written out (none is left on the defaults):
--   * a shop that sold from the selling screen in the last 90 days keeps it (question 2);
--   * the others lose `pos` -- the screen is hidden, nothing is deleted: its sales, its
--     invoices and its reports stay, and the owner can turn it back on in the settings.
-- No shop of another activity is read or written.
--
-- What each shop had is saved first in public.pos_module_backup (20270218000000).
-- Rollback: supabase/rollbacks/20270218_pos_module_lock_mens_shops.down.sql
--
-- On production the founder applies this himself, after reading the phase 0 table.
DO $$
DECLARE
  v jsonb := public.app_pos_module_lock_apply();
BEGIN
  RAISE NOTICE 'men''s tailoring shops: %, keep the selling screen: %, locked: %', v->>'mens_shops', v->>'kept_pos', v->>'locked';
END $$;
