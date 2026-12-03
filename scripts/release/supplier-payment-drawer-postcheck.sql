-- Read-only. After 20270205000000_supplier_payment_drawer_check.sql
-- (seen-live-audit-round3-2026-12-03-task.md, M2). Expect: true, true, true, 1,
-- and anon_can_execute as it was before (the redefinition keeps the grants).
SELECT
  position('drawer_insufficient:' IN pg_get_functiondef(p.oid)) > 0 AS drawer_check,
  position('get_shift_cash_balance(p_shift_id)' IN pg_get_functiondef(p.oid)) > 0 AS uses_drawer_total,
  p.prosecdef AS security_definer,
  (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20270205000000') AS migration_recorded,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute
FROM pg_proc p
WHERE p.oid = 'public.issue_supplier_payment(uuid,uuid,numeric,text,uuid,date,text)'::regprocedure;
