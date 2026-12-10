-- seen-reports-by-role-study.md, phase 5b: who reads a period's money
-- (report_money_readings). The readings themselves: report_readings_test.sql.
--  * The accountant: the money. The warehouse keeper (dashboard.view, no
--    revenue): the counts, no money. Not the cashier nor the tailor.
--  * A branch manager's are their branch's, whatever branch they ask for.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/report_money_readings_access_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(11);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a8000000-0000-4000-8000-0000000000a1', 'Money Access', 'ma-own@example.invalid', '0500000e01', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location) VALUES
  ('b8000000-0000-4000-8000-00000000000a', 'a8000000-0000-4000-8000-0000000000a1', 'الفرع أ', 'أ'),
  ('b8000000-0000-4000-8000-00000000000b', 'a8000000-0000-4000-8000-0000000000a1', 'الفرع ب', 'ب');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('c8000000-0000-4000-8000-0000000000a1', 'a8000000-0000-4000-8000-0000000000a1', 'd8000000-0000-4000-8000-0000000000a1', 'Accountant', 'ma-a@example.invalid', 'accountant',        'active', NULL),
  ('c8000000-0000-4000-8000-0000000000a2', 'a8000000-0000-4000-8000-0000000000a1', 'd8000000-0000-4000-8000-0000000000a2', 'Keeper',     'ma-k@example.invalid', 'warehouse_manager', 'active', NULL),
  ('c8000000-0000-4000-8000-0000000000a3', 'a8000000-0000-4000-8000-0000000000a1', 'd8000000-0000-4000-8000-0000000000a3', 'Cashier',    'ma-c@example.invalid', 'cashier',           'active', NULL),
  ('c8000000-0000-4000-8000-0000000000a4', 'a8000000-0000-4000-8000-0000000000a1', 'd8000000-0000-4000-8000-0000000000a4', 'Tailor',     'ma-t@example.invalid', 'tailor',            'active', NULL),
  ('c8000000-0000-4000-8000-0000000000a5', 'a8000000-0000-4000-8000-0000000000a1', 'd8000000-0000-4000-8000-0000000000a5', 'Manager A',  'ma-m@example.invalid', 'branch_manager',    'active', 'b8000000-0000-4000-8000-00000000000a');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e8000000-0000-4000-8000-0000000000a1', 'a8000000-0000-4000-8000-0000000000a1', 'عميل', '0500000e11');
INSERT INTO public.orders (id, tenant_id, branch_id, customer_id, customer_name, order_number, order_date, delivery_date, total_amount, paid_amount, status, kind) VALUES
  ('98000000-0000-4000-8000-0000000000d1', 'a8000000-0000-4000-8000-0000000000a1', 'b8000000-0000-4000-8000-00000000000a', 'e8000000-0000-4000-8000-0000000000a1', 'عميل', 1, '2026-12-02T10:00:00+03:00', '2026-12-10T00:00:00+00:00', 100, 0, 'sewing', 'tailoring'),
  ('98000000-0000-4000-8000-0000000000d2', 'a8000000-0000-4000-8000-0000000000a1', 'b8000000-0000-4000-8000-00000000000b', 'e8000000-0000-4000-8000-0000000000a1', 'عميل', 2, '2026-12-02T10:00:00+03:00', '2026-12-10T00:00:00+00:00', 300, 0, 'sewing', 'tailoring');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;

SET LOCAL request.jwt.claims = '{"sub":"d8000000-0000-4000-8000-0000000000a1"}';
SELECT is(public.report_money_readings('2026-12-01', '2026-12-06') -> 'sales' -> 'gross', '400'::jsonb, 'the accountant: both branches'' sales');
SELECT is(public.report_money_readings('2026-12-01', '2026-12-06') -> 'receivables' -> 'total', '400'::jsonb, 'and what is owed');

-- The longest period it reads, which the reports page asks for with no «من»
-- (src/components/reports/usePeriodReadings.ts, MAX_PERIOD_DAYS; CI 47638173084).
SELECT lives_ok($$SELECT public.report_money_readings('2016-11-28', '2026-12-06')$$, 'ten years (3660 days) are read');
SELECT throws_ok($$SELECT public.report_money_readings('2026-12-06', '2026-12-01')$$, '22023', NULL, 'a period that ends before it starts is not');

SET LOCAL request.jwt.claims = '{"sub":"d8000000-0000-4000-8000-0000000000a2"}';
SELECT is(public.report_money_readings('2026-12-01', '2026-12-06') -> 'sales' -> 'orders', '2'::jsonb, 'the keeper: the counts');
SELECT is(public.report_money_readings('2026-12-01', '2026-12-06') -> 'sales' -> 'gross', 'null'::jsonb, 'but no money');
SELECT is(public.report_money_readings('2026-12-01', '2026-12-06') -> 'receivables', 'null'::jsonb, 'nor what is owed');

SET LOCAL request.jwt.claims = '{"sub":"d8000000-0000-4000-8000-0000000000a5"}';
SELECT is(public.report_money_readings('2026-12-01', '2026-12-06', 'b8000000-0000-4000-8000-00000000000b') -> 'sales' -> 'gross', '100'::jsonb,
  'a branch manager asking for the other branch gets their own');

SET LOCAL request.jwt.claims = '{"sub":"d8000000-0000-4000-8000-0000000000a3"}';
SELECT throws_ok($$SELECT public.report_money_readings('2026-12-01', '2026-12-06')$$, '42501', NULL, 'not the cashier');

SET LOCAL request.jwt.claims = '{"sub":"d8000000-0000-4000-8000-0000000000a4"}';
SELECT throws_ok($$SELECT public.report_money_readings('2026-12-01', '2026-12-06')$$, '42501', NULL, 'not the tailor');

RESET ROLE;
SELECT ok(NOT has_function_privilege('anon', 'public.report_money_readings(date, date, uuid, timestamptz, timestamptz)', 'EXECUTE'), 'not anonymous');

SELECT * FROM finish();
ROLLBACK;
