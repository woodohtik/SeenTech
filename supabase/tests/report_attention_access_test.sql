-- seen-reports-by-role-study.md, phase 6a: who reads «يحتاج انتباهك» and
-- «حسب الموظف» (report_attention). The readings themselves: report_readings_test.sql.
--  * The accountant: yes. Not the warehouse keeper, the cashier nor the tailor.
--  * A branch manager's are their branch's, whatever branch they ask for.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/report_attention_access_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(8);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ac000000-0000-4000-8000-0000000000a1', 'Attention Access', 'aa-own@example.invalid', '0500000f01', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location) VALUES
  ('bc000000-0000-4000-8000-00000000000a', 'ac000000-0000-4000-8000-0000000000a1', 'الفرع أ', 'أ'),
  ('bc000000-0000-4000-8000-00000000000b', 'ac000000-0000-4000-8000-0000000000a1', 'الفرع ب', 'ب');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('cc000000-0000-4000-8000-0000000000a1', 'ac000000-0000-4000-8000-0000000000a1', 'dc000000-0000-4000-8000-0000000000a1', 'Accountant', 'aa-a@example.invalid', 'accountant',        'active', NULL),
  ('cc000000-0000-4000-8000-0000000000a2', 'ac000000-0000-4000-8000-0000000000a1', 'dc000000-0000-4000-8000-0000000000a2', 'Keeper',     'aa-k@example.invalid', 'warehouse_manager', 'active', NULL),
  ('cc000000-0000-4000-8000-0000000000a3', 'ac000000-0000-4000-8000-0000000000a1', 'dc000000-0000-4000-8000-0000000000a3', 'Cashier',    'aa-c@example.invalid', 'cashier',           'active', NULL),
  ('cc000000-0000-4000-8000-0000000000a4', 'ac000000-0000-4000-8000-0000000000a1', 'dc000000-0000-4000-8000-0000000000a4', 'Tailor',     'aa-t@example.invalid', 'tailor',            'active', NULL),
  ('cc000000-0000-4000-8000-0000000000a5', 'ac000000-0000-4000-8000-0000000000a1', 'dc000000-0000-4000-8000-0000000000a5', 'Manager A',  'aa-m@example.invalid', 'branch_manager',    'active', 'bc000000-0000-4000-8000-00000000000a');
INSERT INTO public.shifts (tenant_id, branch_id, staff_id, staff_name, status, start_time, end_time, discrepancy) VALUES
  ('ac000000-0000-4000-8000-0000000000a1', 'bc000000-0000-4000-8000-00000000000a', 'cc000000-0000-4000-8000-0000000000a3', 'Cashier', 'closed', '2026-12-02T08:00:00+03:00', '2026-12-02T22:00:00+03:00', -20),
  ('ac000000-0000-4000-8000-0000000000a1', 'bc000000-0000-4000-8000-00000000000b', 'cc000000-0000-4000-8000-0000000000a3', 'Cashier', 'closed', '2026-12-03T08:00:00+03:00', '2026-12-03T22:00:00+03:00', 30);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;

SET LOCAL request.jwt.claims = '{"sub":"dc000000-0000-4000-8000-0000000000a1"}';
SELECT is(jsonb_array_length(public.report_attention('2026-12-01', '2026-12-06') -> 'cash' -> 'flagged'), 2, 'the accountant: both branches'' red closings');

SET LOCAL request.jwt.claims = '{"sub":"dc000000-0000-4000-8000-0000000000a5"}';
SELECT is(public.report_attention('2026-12-01', '2026-12-06', 'bc000000-0000-4000-8000-00000000000b') -> 'cash' -> 'flagged' -> 0 -> 'difference', '-20'::jsonb,
  'a branch manager asking for the other branch gets their own');
SELECT is(jsonb_array_length(public.report_attention('2026-12-01', '2026-12-06') -> 'cash' -> 'flagged'), 1, 'and only their own');

SET LOCAL request.jwt.claims = '{"sub":"dc000000-0000-4000-8000-0000000000a2"}';
SELECT throws_ok($$SELECT public.report_attention('2026-12-01', '2026-12-06')$$, '42501', NULL, 'not the warehouse keeper');

SET LOCAL request.jwt.claims = '{"sub":"dc000000-0000-4000-8000-0000000000a3"}';
SELECT throws_ok($$SELECT public.report_attention('2026-12-01', '2026-12-06')$$, '42501', NULL, 'not the cashier');

SET LOCAL request.jwt.claims = '{"sub":"dc000000-0000-4000-8000-0000000000a4"}';
SELECT throws_ok($$SELECT public.report_attention('2026-12-01', '2026-12-06')$$, '42501', NULL, 'not the tailor');

SET LOCAL request.jwt.claims = '{"sub":"dc000000-0000-4000-8000-0000000000a1"}';
SELECT throws_ok($$SELECT public.report_attention('2026-12-06', '2026-12-01')$$, '22023', NULL, 'a period that ends before it starts is refused');

RESET ROLE;
SELECT ok(NOT has_function_privilege('anon', 'public.report_attention(date, date, uuid, timestamptz)', 'EXECUTE'), 'not anonymous');

SELECT * FROM finish();
ROLLBACK;
