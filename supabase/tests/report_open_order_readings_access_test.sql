-- seen-reports-by-role-study.md, phase 5a: who reads the open orders'
-- readings (report_open_order_readings). The readings themselves:
-- report_readings_test.sql (generated from src/shared/readingsCases.json).
--  * The counter, a manager, the owner -- dashboard.orders. Not the tailor
--    (no amounts for them, principle 5), not the warehouse keeper.
--  * A branch manager's are their branch's, whatever branch they ask for.
--  * The shop's own orders only.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/report_open_order_readings_access_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(8);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a6000000-0000-4000-8000-0000000000a1', 'Readings Access', 'ra-own@example.invalid', '0500000d01', 'active', true, 'mens_tailoring'),
  ('a6000000-0000-4000-8000-0000000000a2', 'Other Shop',      'ra-oth@example.invalid', '0500000d02', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location) VALUES
  ('b6000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-0000000000a1', 'الفرع أ', 'أ'),
  ('b6000000-0000-4000-8000-00000000000b', 'a6000000-0000-4000-8000-0000000000a1', 'الفرع ب', 'ب');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('c6000000-0000-4000-8000-0000000000a1', 'a6000000-0000-4000-8000-0000000000a1', 'd6000000-0000-4000-8000-0000000000a1', 'Owner',     'ra-o@example.invalid', 'owner',             'active', NULL),
  ('c6000000-0000-4000-8000-0000000000a2', 'a6000000-0000-4000-8000-0000000000a1', 'd6000000-0000-4000-8000-0000000000a2', 'Cashier',   'ra-c@example.invalid', 'cashier',           'active', NULL),
  ('c6000000-0000-4000-8000-0000000000a3', 'a6000000-0000-4000-8000-0000000000a1', 'd6000000-0000-4000-8000-0000000000a3', 'Tailor',    'ra-t@example.invalid', 'tailor',            'active', NULL),
  ('c6000000-0000-4000-8000-0000000000a4', 'a6000000-0000-4000-8000-0000000000a1', 'd6000000-0000-4000-8000-0000000000a4', 'Keeper',    'ra-k@example.invalid', 'warehouse_manager', 'active', NULL),
  ('c6000000-0000-4000-8000-0000000000a5', 'a6000000-0000-4000-8000-0000000000a1', 'd6000000-0000-4000-8000-0000000000a5', 'Manager A', 'ra-m@example.invalid', 'branch_manager',    'active', 'b6000000-0000-4000-8000-00000000000a'),
  ('c6000000-0000-4000-8000-0000000000a6', 'a6000000-0000-4000-8000-0000000000a2', 'd6000000-0000-4000-8000-0000000000a6', 'Other',     'ra-x@example.invalid', 'owner',             'active', NULL);
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e6000000-0000-4000-8000-0000000000a1', 'a6000000-0000-4000-8000-0000000000a1', 'عميل', '0500000d11'),
  ('e6000000-0000-4000-8000-0000000000a2', 'a6000000-0000-4000-8000-0000000000a2', 'عميل', '0500000d12');
-- One late order in each branch, and one in the other shop.
INSERT INTO public.orders (id, tenant_id, branch_id, customer_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, kind) VALUES
  ('96000000-0000-4000-8000-0000000000d1', 'a6000000-0000-4000-8000-0000000000a1', 'b6000000-0000-4000-8000-00000000000a', 'e6000000-0000-4000-8000-0000000000a1', 'عميل', 1, '2026-12-01T00:00:00+00:00', 100, 0, 'sewing', 'tailoring'),
  ('96000000-0000-4000-8000-0000000000d2', 'a6000000-0000-4000-8000-0000000000a1', 'b6000000-0000-4000-8000-00000000000b', 'e6000000-0000-4000-8000-0000000000a1', 'عميل', 2, '2026-12-01T00:00:00+00:00', 100, 0, 'sewing', 'tailoring'),
  ('96000000-0000-4000-8000-0000000000d3', 'a6000000-0000-4000-8000-0000000000a2', NULL,                                   'e6000000-0000-4000-8000-0000000000a2', 'عميل', 1, '2026-12-01T00:00:00+00:00', 100, 0, 'sewing', 'tailoring');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d6000000-0000-4000-8000-0000000000a1"}';
SELECT is(public.report_open_order_readings(NULL, '2026-12-06T10:00:00+03:00') -> 'late' -> 'ids',
  '["96000000-0000-4000-8000-0000000000d1", "96000000-0000-4000-8000-0000000000d2"]'::jsonb,
  'the owner: both branches, not the other shop''s order');
SELECT is(public.report_open_order_readings('b6000000-0000-4000-8000-00000000000b', '2026-12-06T10:00:00+03:00') -> 'late' -> 'ids',
  '["96000000-0000-4000-8000-0000000000d2"]'::jsonb,
  'the owner asks for one branch: that branch''s');

SET LOCAL request.jwt.claims = '{"sub":"d6000000-0000-4000-8000-0000000000a2"}';
SELECT lives_ok($$SELECT public.report_open_order_readings()$$, 'the cashier reads them (the orders desk)');

SET LOCAL request.jwt.claims = '{"sub":"d6000000-0000-4000-8000-0000000000a5"}';
SELECT is(public.report_open_order_readings(NULL, '2026-12-06T10:00:00+03:00') -> 'late' -> 'ids',
  '["96000000-0000-4000-8000-0000000000d1"]'::jsonb,
  'a branch manager: their branch only');
SELECT is(public.report_open_order_readings('b6000000-0000-4000-8000-00000000000b', '2026-12-06T10:00:00+03:00') -> 'late' -> 'ids',
  '["96000000-0000-4000-8000-0000000000d1"]'::jsonb,
  'a branch manager asking for the other branch still gets their own');

SET LOCAL request.jwt.claims = '{"sub":"d6000000-0000-4000-8000-0000000000a3"}';
SELECT throws_ok($$SELECT public.report_open_order_readings()$$, '42501', NULL, 'not the tailor');

SET LOCAL request.jwt.claims = '{"sub":"d6000000-0000-4000-8000-0000000000a4"}';
SELECT throws_ok($$SELECT public.report_open_order_readings()$$, '42501', NULL, 'not the warehouse keeper');

RESET ROLE;
SELECT ok(NOT has_function_privilege('anon', 'public.report_open_order_readings(uuid, timestamptz, integer)', 'EXECUTE'), 'not anonymous');

SELECT * FROM finish();
ROLLBACK;
