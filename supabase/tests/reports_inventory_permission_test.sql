-- seen-reports-by-role-study.md, ف4 (Q9): «تقارير المخزون والموردين» --
-- the warehouse keeper opens the stock and suppliers reports; the cashier
-- and the tailor do not.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/reports_inventory_permission_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(4);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test) VALUES
  ('a6000000-0000-4000-8000-000000000001', 'Stock Reports Shop', 'stock-rep@example.invalid', '0500000601', 'active', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status) VALUES
  ('c6000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000001', 'Warehouse', 'stock-wh@example.invalid', 'warehouse_manager', NULL, 'active'),
  ('c6000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000002', 'Cashier', 'stock-cash@example.invalid', 'cashier', NULL, 'active'),
  ('c6000000-0000-4000-8000-000000000003', 'a6000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000003', 'Tailor', 'stock-tail@example.invalid', 'tailor', NULL, 'active');
SET session_replication_role = DEFAULT;

SELECT is((public.app_effective_permissions('c6000000-0000-4000-8000-000000000001') ->> 'reports.inventory')::boolean, true,
  'the warehouse keeper has the stock and suppliers reports');
SELECT is((public.app_effective_permissions('c6000000-0000-4000-8000-000000000001') ->> 'reports.view')::boolean, false,
  'and still not the whole reports page');
SELECT is((public.app_effective_permissions('c6000000-0000-4000-8000-000000000002') ->> 'reports.inventory')::boolean, false,
  'the cashier does not');
SELECT is((public.app_effective_permissions('c6000000-0000-4000-8000-000000000003') ->> 'reports.inventory')::boolean, false,
  'the tailor does not');

SELECT * FROM finish();
ROLLBACK;
