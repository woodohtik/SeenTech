-- seen-permissions-audit-2026-12-10-task.md, phase 4: no write policy on a
-- shop's table is "any employee of the shop". A policy for INSERT, UPDATE,
-- DELETE or ALL on a table with tenant_id whose condition checks the shop
-- (app_current_tenant_id()) without a permission (app_has_permission) fails
-- here -- unless the table is named below, each with its reason. A new table
-- that forgets the permission stops CI.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/no_tenant_only_writes_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(2);

-- The policies that ask only for the shop: 'table:command'.
CREATE FUNCTION pg_temp.tenant_only_writes() RETURNS SETOF text LANGUAGE sql AS $$
  SELECT p.tablename || ':' || p.cmd
    FROM pg_policies p
   WHERE p.schemaname = 'public'
     AND p.cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
     AND EXISTS (SELECT 1 FROM information_schema.columns c
                  WHERE c.table_schema = 'public' AND c.table_name = p.tablename AND c.column_name = 'tenant_id')
     AND (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '')) ~ 'app_current_tenant_id\(\)'
     AND (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '')) !~ 'app_has_permission'
$$;

CREATE TEMP TABLE allowed (key text PRIMARY KEY, why text NOT NULL);
INSERT INTO allowed VALUES
  -- Q3: the writer is the caller (the *_actor_is_caller triggers); alerts and logs.
  ('notifications:INSERT', 'Q3: alerts, written by the caller'),
  ('notifications:UPDATE', 'Q3: marking one''s alerts read'),
  ('notifications:DELETE', 'Q3: clearing one''s alerts'),
  ('audit_logs:INSERT', 'Q3: the actor is the caller (audit_logs_actor_is_caller)'),
  ('security_logs:INSERT', 'Q3: the actor is the caller (security_logs_actor_is_caller)'),
  ('employee_activity_logs:INSERT', 'Q3: the actor is the caller'),
  -- Refused anyway by a trigger, whatever the policy says.
  ('order_items:INSERT', 'guard_financial_columns refuses a direct insert: the functions only'),
  ('staff:UPDATE', 'staff_column_protection_guard, staff_no_self_escalation, staff_role_grant_guard and staff_identity_guard decide each column'),
  -- Open: found by the 10 December 2026 audit outside its decisions (Q1 to Q4),
  -- reported to the founder for a follow-up task. Taking one off this list
  -- is the point; adding one needs the same note.
  ('orders:INSERT', 'open (10 Dec 2026): the offline outbox inserts orders; needs orders.create'),
  ('tenant_categories:INSERT', 'open (10 Dec 2026): the category pickers write it; key to decide'),
  ('tenant_categories:UPDATE', 'open (10 Dec 2026): key to decide'),
  ('tenant_categories:DELETE', 'open (10 Dec 2026): key to decide'),
  ('inventory_adjustments:ALL', 'open (10 Dec 2026): the client only reads; functions write'),
  ('adjustment_items:ALL', 'open (10 Dec 2026): the client only reads; functions write'),
  ('stock_operations:ALL', 'open (10 Dec 2026): the functions'' replay keys; the client never writes'),
  ('listings:ALL', 'open (10 Dec 2026): no client write found'),
  ('fabric_uoms:ALL', 'open (10 Dec 2026): no client write found'),
  ('item_uom_conversions:ALL', 'open (10 Dec 2026): no client write found'),
  ('uom_conversion_logs:ALL', 'open (10 Dec 2026): record_uom_conversion writes it');

-- 1. The check sees a table that forgets the permission (planted here, rolled back).
CREATE TABLE public.zz_forgot_permission (id uuid PRIMARY KEY, tenant_id uuid);
CREATE POLICY zz_forgot_permission_insert ON public.zz_forgot_permission FOR INSERT
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
SELECT ok('zz_forgot_permission:INSERT' IN (SELECT pg_temp.tenant_only_writes()),
          'a new table with a shop-only write policy is caught');
DROP TABLE public.zz_forgot_permission;

-- 2. None outside the named list.
SELECT is(
  (SELECT coalesce(array_agg(w ORDER BY w), '{}') FROM pg_temp.tenant_only_writes() w WHERE w NOT IN (SELECT key FROM allowed)),
  '{}'::text[],
  'every shop-only write policy is named, with its reason');

SELECT * FROM finish();
ROLLBACK;
