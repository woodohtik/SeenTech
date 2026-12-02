-- Read-only. After 20270204000000_dashboard_returns_customers.sql
-- (seen-live-audit-round2-2026-12-02-task.md, M5/M6). Expect: true, true, false, 1,
-- and anon_can_execute as it was before (the redefinition keeps the grants).
SELECT
  position('public.sales_returns sr' IN pg_get_functiondef(p.oid)) > 0 AS refunds_taken_off,
  position($q$customer_id <> '' AND (p_active_since$q$ IN pg_get_functiondef(p.oid)) > 0 AS walk_in_not_a_customer,
  p.prosecdef AS security_definer,
  (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20270204000000') AS migration_recorded,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute
FROM pg_proc p
WHERE p.oid = 'public.get_dashboard_stats(uuid,uuid,jsonb,jsonb,timestamptz)'::regprocedure;
