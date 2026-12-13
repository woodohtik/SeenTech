-- seen-readings-design-task.md, phase 3 (Q1): a cashier's shortages and overages apart.
-- «مجموع الفرق» added them up, so a cashier short 60 and over 60 read 0.00 while
-- two closings were over the limit. by_cashier now has short (the negatives' sum)
-- and over (the positives' sum); total stays for whoever still reads it.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/report_attention_short_over_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(6);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ad000000-0000-4000-8000-0000000000a1', 'Short And Over', 'so-own@example.invalid', '0500000f02', 'active', true, 'mens_tailoring');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('cd000000-0000-4000-8000-0000000000a1', 'ad000000-0000-4000-8000-0000000000a1', 'dd000000-0000-4000-8000-0000000000a1', 'Accountant', 'so-a@example.invalid', 'accountant', 'active', NULL),
  ('cd000000-0000-4000-8000-0000000000a2', 'ad000000-0000-4000-8000-0000000000a1', 'dd000000-0000-4000-8000-0000000000a2', 'Ahmad',      'so-1@example.invalid', 'cashier',    'active', NULL),
  ('cd000000-0000-4000-8000-0000000000a3', 'ad000000-0000-4000-8000-0000000000a1', 'dd000000-0000-4000-8000-0000000000a3', 'Salem',      'so-2@example.invalid', 'cashier',    'active', NULL);
INSERT INTO public.shifts (tenant_id, staff_id, staff_name, status, start_time, end_time, discrepancy) VALUES
  ('ad000000-0000-4000-8000-0000000000a1', 'cd000000-0000-4000-8000-0000000000a2', 'Ahmad', 'closed', '2026-12-02T08:00:00+03:00', '2026-12-02T22:00:00+03:00', -60),
  ('ad000000-0000-4000-8000-0000000000a1', 'cd000000-0000-4000-8000-0000000000a2', 'Ahmad', 'closed', '2026-12-03T08:00:00+03:00', '2026-12-03T22:00:00+03:00', 60),
  ('ad000000-0000-4000-8000-0000000000a1', 'cd000000-0000-4000-8000-0000000000a3', 'Salem', 'closed', '2026-12-03T08:00:00+03:00', '2026-12-03T22:00:00+03:00', -4.5);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd000000-0000-4000-8000-0000000000a1"}';

-- 1-4. Short 60, over 60: two over the limit, and the old sum still 0 for compatibility.
SELECT is(public.report_attention('2026-12-01', '2026-12-06') -> 'cash' -> 'by_cashier' -> 0 -> 'short', '-60'::jsonb, 'short 60: the shortages alone');
SELECT is(public.report_attention('2026-12-01', '2026-12-06') -> 'cash' -> 'by_cashier' -> 0 -> 'over', '60'::jsonb, 'over 60: the overages alone');
SELECT is(public.report_attention('2026-12-01', '2026-12-06') -> 'cash' -> 'by_cashier' -> 0 -> 'flagged', '2'::jsonb, 'both closings over the limit');
SELECT is(public.report_attention('2026-12-01', '2026-12-06') -> 'cash' -> 'by_cashier' -> 0 -> 'total', '0'::jsonb, 'total stays, and still cancels out');

-- 5-6. Only short: over is 0, not null.
SELECT is(public.report_attention('2026-12-01', '2026-12-06') -> 'cash' -> 'by_cashier' -> 1 -> 'short', '-4.5'::jsonb, 'a small shortage');
SELECT is(public.report_attention('2026-12-01', '2026-12-06') -> 'cash' -> 'by_cashier' -> 1 -> 'over', '0'::jsonb, 'no overage is 0');

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
