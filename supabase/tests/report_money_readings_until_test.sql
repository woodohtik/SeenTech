-- seen-role-readings-gaps-task.md, phase 1 (Q1, card 1): the owner's
-- «الرئيسية» sets today's net sales against the same day last week up to the
-- same hour -- report_money_readings(..., p_until) stops the day there.
-- Without p_until the period is whole days, as before.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/report_money_readings_until_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(7);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a8100000-0000-4000-8000-0000000000a1', 'Money Until', 'mu-own@example.invalid', '0500000f01', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location) VALUES
  ('b8100000-0000-4000-8000-00000000000a', 'a8100000-0000-4000-8000-0000000000a1', 'الفرع', 'أ');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('c8100000-0000-4000-8000-0000000000a1', 'a8100000-0000-4000-8000-0000000000a1', 'd8100000-0000-4000-8000-0000000000a1', 'Owner', 'mu-o@example.invalid', 'owner', 'active', NULL);
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e8100000-0000-4000-8000-0000000000a1', 'a8100000-0000-4000-8000-0000000000a1', 'عميل', '0500000f11');
-- One sale in the morning, one in the evening of 3 December (Riyadh).
INSERT INTO public.orders (id, tenant_id, branch_id, customer_id, customer_name, order_number, order_date, delivery_date, total_amount, paid_amount, status, kind) VALUES
  ('98100000-0000-4000-8000-0000000000d1', 'a8100000-0000-4000-8000-0000000000a1', 'b8100000-0000-4000-8000-00000000000a', 'e8100000-0000-4000-8000-0000000000a1', 'عميل', 1, '2026-12-03T09:00:00+03:00', '2026-12-10T00:00:00+00:00', 100, 100, 'sewing', 'tailoring'),
  ('98100000-0000-4000-8000-0000000000d2', 'a8100000-0000-4000-8000-0000000000a1', 'b8100000-0000-4000-8000-00000000000a', 'e8100000-0000-4000-8000-0000000000a1', 'عميل', 2, '2026-12-03T20:00:00+03:00', '2026-12-10T00:00:00+00:00', 300, 300, 'sewing', 'tailoring');
INSERT INTO public.payments (tenant_id, order_id, amount, method, received_at) VALUES
  ('a8100000-0000-4000-8000-0000000000a1', '98100000-0000-4000-8000-0000000000d1', 100, 'cash',    '2026-12-03T09:00:00+03:00'),
  ('a8100000-0000-4000-8000-0000000000a1', '98100000-0000-4000-8000-0000000000d2', 300, 'network', '2026-12-03T20:00:00+03:00');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d8100000-0000-4000-8000-0000000000a1"}';

SELECT is(public.report_money_readings('2026-12-03', '2026-12-03') -> 'sales' -> 'net', '400'::jsonb, 'the whole day, as before');
SELECT is(public.report_money_readings('2026-12-03', '2026-12-03', NULL, now(), '2026-12-03T12:00:00+03:00') -> 'sales' -> 'net', '100'::jsonb,
  'up to noon: the morning''s sale only');
SELECT is(public.report_money_readings('2026-12-03', '2026-12-03', NULL, now(), '2026-12-03T12:00:00+03:00') -> 'sales' -> 'orders', '1'::jsonb,
  'and its count');
SELECT is(public.report_money_readings('2026-12-03', '2026-12-03', NULL, now(), '2026-12-03T12:00:00+03:00') -> 'collected' -> 'total', '100'::jsonb,
  'the money in up to noon');
SELECT is(public.report_money_readings('2026-12-03', '2026-12-03', NULL, now(), '2026-12-04T12:00:00+03:00') -> 'sales' -> 'net', '400'::jsonb,
  'a cap after the period changes nothing');

RESET ROLE;
SELECT ok(NOT has_function_privilege('anon', 'public.report_money_readings(date, date, uuid, timestamptz, timestamptz)', 'EXECUTE'), 'not anonymous');
SELECT ok(has_function_privilege('authenticated', 'public.report_money_readings(date, date, uuid, timestamptz, timestamptz)', 'EXECUTE'), 'signed-in staff');

SELECT * FROM finish();
ROLLBACK;
