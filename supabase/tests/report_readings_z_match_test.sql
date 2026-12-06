-- seen-reports-by-role-study.md, phase 5c: the shift's Z report (close_shift)
-- and the period's readings (report_money_readings) say the same about the
-- same money. close_shift is not changed (its figures are the database's
-- already); this holds them to one definition: a shift whose payments and
-- orders all fall on one Riyadh day gives, for that day,
--  * the same money in by method (cash, network, bank transfer),
--  * the same manual and offers' discounts.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/report_readings_z_match_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(5);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a9000000-0000-4000-8000-0000000000a1', 'Z Match', 'zm-own@example.invalid', '0500000f01', 'active', true, 'mens_tailoring');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('c9000000-0000-4000-8000-0000000000a1', 'a9000000-0000-4000-8000-0000000000a1', 'd9000000-0000-4000-8000-0000000000a1', 'Owner', 'zm-o@example.invalid', 'owner', 'active');
INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('f9000000-0000-4000-8000-0000000000a1', 'a9000000-0000-4000-8000-0000000000a1', 'c9000000-0000-4000-8000-0000000000a1', 'Owner', 0, 'open', '2026-12-05T08:00:00+03:00');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e9000000-0000-4000-8000-0000000000a1', 'a9000000-0000-4000-8000-0000000000a1', 'عميل', '0500000f11');
-- Two sales in the shift (one with a manual discount, one with an offer's),
-- and a tailoring order's settlement taken in it.
INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, order_date, delivery_date, total_amount, paid_amount, tax_amount, tax_rate, discount_amount, offer_discount_amount, status, kind, shift_id) VALUES
  ('99000000-0000-4000-8000-0000000000d1', 'a9000000-0000-4000-8000-0000000000a1', 'e9000000-0000-4000-8000-0000000000a1', 'عميل', 1, '2026-12-05T10:00:00+03:00', '2026-12-05T00:00:00+00:00', 115, 115, 15, 0.15, 8.7,  0, 'delivered', 'pos_sale', 'f9000000-0000-4000-8000-0000000000a1'),
  ('99000000-0000-4000-8000-0000000000d2', 'a9000000-0000-4000-8000-0000000000a1', 'e9000000-0000-4000-8000-0000000000a1', 'عميل', 2, '2026-12-05T11:00:00+03:00', '2026-12-05T00:00:00+00:00', 230, 230, 30, 0.15, 0,   20, 'delivered', 'pos_sale', 'f9000000-0000-4000-8000-0000000000a1'),
  ('99000000-0000-4000-8000-0000000000d3', 'a9000000-0000-4000-8000-0000000000a1', 'e9000000-0000-4000-8000-0000000000a1', 'عميل', 3, '2026-12-05T12:00:00+03:00', '2026-12-09T00:00:00+00:00', 400, 400, 0,  0,    0,    0, 'sewing',    'tailoring', 'f9000000-0000-4000-8000-0000000000a1');
INSERT INTO public.payments (tenant_id, order_id, amount, method, shift_id, received_at) VALUES
  ('a9000000-0000-4000-8000-0000000000a1', '99000000-0000-4000-8000-0000000000d1', 115, 'cash',          'f9000000-0000-4000-8000-0000000000a1', '2026-12-05T10:00:00+03:00'),
  ('a9000000-0000-4000-8000-0000000000a1', '99000000-0000-4000-8000-0000000000d2', 230, 'network',       'f9000000-0000-4000-8000-0000000000a1', '2026-12-05T11:00:00+03:00'),
  ('a9000000-0000-4000-8000-0000000000a1', '99000000-0000-4000-8000-0000000000d3', 150, 'cash',          'f9000000-0000-4000-8000-0000000000a1', '2026-12-05T12:00:00+03:00'),
  ('a9000000-0000-4000-8000-0000000000a1', '99000000-0000-4000-8000-0000000000d3', 250, 'bank_transfer', 'f9000000-0000-4000-8000-0000000000a1', '2026-12-05T12:05:00+03:00');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d9000000-0000-4000-8000-0000000000a1"}';

CREATE TEMP TABLE z ON COMMIT DROP AS
SELECT public.close_shift('f9000000-1000-4000-8000-0000000000a1'::uuid, 'f9000000-0000-4000-8000-0000000000a1'::uuid, 265, NULL) -> 'totals' AS t;
CREATE TEMP TABLE m ON COMMIT DROP AS
SELECT public.report_money_readings('2026-12-05', '2026-12-05', NULL, '2026-12-05T20:00:00+03:00') AS r;

SELECT is((SELECT (r -> 'collected' -> 'by_method' ->> 'cash')::numeric FROM m), (SELECT (t ->> 'cash')::numeric FROM z),
  'cash: the readings say what Z says');
SELECT is((SELECT (r -> 'collected' -> 'by_method' ->> 'network')::numeric FROM m), (SELECT (t ->> 'card')::numeric FROM z),
  'network (Z''s card)');
SELECT is((SELECT (r -> 'collected' -> 'by_method' ->> 'bank_transfer')::numeric FROM m), (SELECT (t ->> 'bank_transfer')::numeric FROM z),
  'bank transfer');
SELECT is((SELECT (r -> 'discounts' ->> 'manual')::numeric FROM m), (SELECT (t ->> 'discounts')::numeric FROM z),
  'the manual discount');
SELECT is((SELECT (r -> 'discounts' ->> 'offers')::numeric FROM m), (SELECT (t ->> 'offerDiscounts')::numeric FROM z),
  'the offers'' discounts');

SELECT * FROM finish();
ROLLBACK;
