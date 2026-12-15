-- seen-split-payment-task.md, phase 1: a payment in parts (cash and network) in one step.
-- record_order_payment_split takes every part through record_order_payment (untouched), so
-- each part is a payments row of its own method, on the same shift and the same invoice;
-- all parts or none; the same operation twice is one payment. create_tailoring_order takes
-- an optional payment_parts for a deposit in parts; without it, it is as before.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/record_order_payment_split_test.sql
BEGIN;
SELECT plan(33);

SET session_replication_role = replica;

INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, vat_number, is_tax_enabled, default_tax_rate, tax_settings) VALUES
  ('a7a70000-0000-4000-8000-000000000001', 'Split Pay Shop', 'split-shop@example.invalid', '0500017001', 'active', true, 'mens_tailoring',
   '300000000000003', true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b7a70000-0000-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'Main', 'Test', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c7a70000-0000-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'd7a70000-0000-4000-8000-000000000001',
   'Owner', 'split-owner@example.invalid', 'owner', NULL, 'active', 'b7a70000-0000-4000-8000-000000000001'),
  ('c7a70000-0000-4000-8000-000000000002', 'a7a70000-0000-4000-8000-000000000001', 'd7a70000-0000-4000-8000-000000000002',
   'Accountant', 'split-acc@example.invalid', 'accountant', NULL, 'active', 'b7a70000-0000-4000-8000-000000000001'),
  ('c7a70000-0000-4000-8000-000000000003', 'a7a70000-0000-4000-8000-000000000001', 'd7a70000-0000-4000-8000-000000000003',
   'Cashier', 'split-cashier@example.invalid', 'cashier', NULL, 'active', 'b7a70000-0000-4000-8000-000000000001');
INSERT INTO public.customers (id, tenant_id, name, phone, measurements) VALUES
  ('e7a70000-0000-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'Split Customer', '0500017011', '{}'::jsonb);
-- Only the owner has an open shift; the cashier has none.
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status) VALUES
  ('57a70000-0000-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'b7a70000-0000-4000-8000-000000000001',
   'c7a70000-0000-4000-8000-000000000001', 'Owner', 0, 'open');

SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-000000000001"}';

-- Orders of 575 (A, B) and 100 (C), nothing paid.
SELECT public.create_tailoring_order('17a70000-0000-4000-8000-00000000000a'::uuid,
  '{"customer_id":"e7a70000-0000-4000-8000-000000000001","paid_amount":0,"payment_method":"cash_on_delivery"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":575}]'::jsonb);
SELECT public.create_tailoring_order('17a70000-0000-4000-8000-00000000000b'::uuid,
  '{"customer_id":"e7a70000-0000-4000-8000-000000000001","paid_amount":0,"payment_method":"cash_on_delivery"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":575}]'::jsonb);
SELECT public.create_tailoring_order('17a70000-0000-4000-8000-00000000000c'::uuid,
  '{"customer_id":"e7a70000-0000-4000-8000-000000000001","paid_amount":0,"payment_method":"cash_on_delivery"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);

-- 1-7: A is paid 200 cash + 375 network in one step.
SELECT lives_ok($$ SELECT public.record_order_payment_split('27a70000-0000-4000-8000-000000000001',
  '17a70000-0000-4000-8000-00000000000a',
  '[{"method":"cash","amount":200,"note":"نقدي 200"},{"method":"network","amount":375,"note":"شبكة 375"}]'::jsonb) $$,
  'a payment of 200 cash + 375 network is taken');
SELECT is((SELECT string_agg(method::text || ' ' || amount::text, ', ' ORDER BY amount) FROM public.payments
            WHERE order_id = '17a70000-0000-4000-8000-00000000000a'),
  'cash 200.00, network 375.00', 'two payments rows, each with its own method');
SELECT is((SELECT count(DISTINCT shift_id)::int || ' ' || min(shift_id::text) FROM public.payments
            WHERE order_id = '17a70000-0000-4000-8000-00000000000a'),
  '1 57a70000-0000-4000-8000-000000000001', 'both on the owner''s open shift');
SELECT is((SELECT paid_amount FROM public.orders WHERE id = '17a70000-0000-4000-8000-00000000000a'),
  575::numeric, 'paid_amount is the sum, 575');
SELECT is((SELECT count(*)::int FROM public.tax_invoices WHERE order_id = '17a70000-0000-4000-8000-00000000000a'),
  1, 'one tax invoice for the order, not two');
SELECT is((SELECT count(DISTINCT invoice_id)::int FROM public.payments
            WHERE order_id = '17a70000-0000-4000-8000-00000000000a' AND invoice_id IS NOT NULL),
  1, 'the second part is tied to that invoice');
SELECT is((SELECT string_agg(notes, ' | ' ORDER BY notes) FROM public.order_history
            WHERE order_id = '17a70000-0000-4000-8000-00000000000a' AND notes IN ('نقدي 200', 'شبكة 375')),
  'شبكة 375 | نقدي 200', 'a history line for each part, with its note');

-- 8-9: the same operation again: the same result, no second payment.
SELECT is((public.record_order_payment_split('27a70000-0000-4000-8000-000000000001',
  '17a70000-0000-4000-8000-00000000000a',
  '[{"method":"cash","amount":200},{"method":"network","amount":375}]'::jsonb))->>'replayed',
  'true', 'the same operation is answered as a replay');
SELECT is((SELECT count(*)::int FROM public.payments WHERE order_id = '17a70000-0000-4000-8000-00000000000a'),
  2, 'still two payments');

-- 10-11: more than what is left (500 + 100 of 575): refused, and nothing is saved.
SELECT throws_ok($$ SELECT public.record_order_payment_split('27a70000-0000-4000-8000-000000000002',
  '17a70000-0000-4000-8000-00000000000b',
  '[{"method":"cash","amount":500},{"method":"network","amount":100}]'::jsonb) $$,
  '23514', NULL, 'parts above what is left are refused');
SELECT is((SELECT (SELECT count(*) FROM public.payments WHERE order_id = o.id)::text || ' ' || o.paid_amount::text
             FROM public.orders o WHERE o.id = '17a70000-0000-4000-8000-00000000000b'),
  '0 0.00', 'no part of it is saved: no payment, nothing paid');

-- 12-16: the parts themselves.
SELECT throws_ok($$ SELECT public.record_order_payment_split(gen_random_uuid(), '17a70000-0000-4000-8000-00000000000b',
  '[{"method":"cash","amount":100},{"method":"cash","amount":100}]'::jsonb) $$,
  '22023', NULL, 'the same method twice is refused');
SELECT throws_ok($$ SELECT public.record_order_payment_split(gen_random_uuid(), '17a70000-0000-4000-8000-00000000000b',
  '[{"method":"cash","amount":100},{"method":"network","amount":0}]'::jsonb) $$,
  '22023', NULL, 'a part of zero is refused');
SELECT throws_ok($$ SELECT public.record_order_payment_split(gen_random_uuid(), '17a70000-0000-4000-8000-00000000000b',
  '[]'::jsonb) $$,
  '22023', NULL, 'no parts is refused');
SELECT throws_ok($$ SELECT public.record_order_payment_split(gen_random_uuid(), '17a70000-0000-4000-8000-00000000000b',
  '[{"method":"cash","amount":1},{"method":"network","amount":1},{"method":"bank_transfer","amount":1},{"method":"cash","amount":1}]'::jsonb) $$,
  '22023', NULL, 'more than three parts is refused');
SELECT throws_ok($$ SELECT public.record_order_payment_split(gen_random_uuid(), '17a70000-0000-4000-8000-00000000000b',
  '[{"method":"cash","amount":100},{"method":"partial","amount":100}]'::jsonb) $$,
  '22023', NULL, 'a method that is not cash, network or bank transfer is refused');

-- 17-18: delivered with the last riyal (C: 40 cash + 60 network, then delivered).
SELECT is((public.record_order_payment_split('27a70000-0000-4000-8000-000000000003',
  '17a70000-0000-4000-8000-00000000000c',
  '[{"method":"cash","amount":40},{"method":"network","amount":60}]'::jsonb, NULL, 'delivered', 'delivered'))->>'completed',
  'true', 'settled in parts and delivered in one step');
SELECT is((SELECT status::text FROM public.orders WHERE id = '17a70000-0000-4000-8000-00000000000c'),
  'delivered', 'the order is delivered');

-- 19-24: a new order with a deposit in parts.
SELECT is((public.create_tailoring_order('17a70000-0000-4000-8000-00000000000d'::uuid,
  '{"customer_id":"e7a70000-0000-4000-8000-000000000001","paid_amount":300,"payment_method":"network",
    "payment_parts":[{"method":"cash","amount":100,"note":"عربون نقدي"},{"method":"network","amount":200,"note":"عربون شبكة"}]}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":575}]'::jsonb))->>'deposit_skipped',
  'false', 'a new order with a deposit of 100 cash + 200 network is saved');
SELECT is((SELECT string_agg(method::text || ' ' || amount::text, ', ' ORDER BY amount) FROM public.payments
            WHERE order_id = '17a70000-0000-4000-8000-00000000000d'),
  'cash 100.00, network 200.00', 'its deposit is two payments');
SELECT is((SELECT paid_amount FROM public.orders WHERE id = '17a70000-0000-4000-8000-00000000000d'),
  300::numeric, 'paid 300');
SELECT is((SELECT payment_method::text FROM public.orders WHERE id = '17a70000-0000-4000-8000-00000000000d'),
  'network', 'the order''s payment method is the larger part''s');
SELECT is((SELECT count(*)::int FROM public.tax_invoices WHERE order_id = '17a70000-0000-4000-8000-00000000000d'),
  1, 'and one invoice');
SELECT throws_ok($$ SELECT public.create_tailoring_order('17a70000-0000-4000-8000-00000000000e'::uuid,
  '{"customer_id":"e7a70000-0000-4000-8000-000000000001","paid_amount":300,"payment_method":"cash",
    "payment_parts":[{"method":"cash","amount":100},{"method":"network","amount":150}]}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":575}]'::jsonb) $$,
  '22023', NULL, 'parts that do not add up to the paid amount are refused');

-- 25: equal parts: the order says cash.
SELECT public.create_tailoring_order('17a70000-0000-4000-8000-000000000010'::uuid,
  '{"customer_id":"e7a70000-0000-4000-8000-000000000001","paid_amount":100,"payment_method":"network",
    "payment_parts":[{"method":"network","amount":50},{"method":"cash","amount":50}]}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);
SELECT is((SELECT payment_method::text FROM public.orders WHERE id = '17a70000-0000-4000-8000-000000000010'),
  'cash', 'equal parts: the order''s payment method is cash');

-- 26-27: without payment_parts, as before: one payment of its method.
SELECT public.create_tailoring_order('17a70000-0000-4000-8000-00000000000f'::uuid,
  '{"customer_id":"e7a70000-0000-4000-8000-000000000001","paid_amount":50,"payment_method":"cash"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);
SELECT is((SELECT string_agg(method::text || ' ' || amount::text, ', ') FROM public.payments
            WHERE order_id = '17a70000-0000-4000-8000-00000000000f'),
  'cash 50.00', 'an order without payment_parts: one payment, as before');
SELECT is((SELECT payment_method::text FROM public.orders WHERE id = '17a70000-0000-4000-8000-00000000000f'),
  'cash', 'with the method it was sent');
RESET ROLE;

-- 28: staff without payments.collect.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-000000000002"}';
SELECT throws_ok($$ SELECT public.record_order_payment_split(gen_random_uuid(), '17a70000-0000-4000-8000-00000000000b',
  '[{"method":"cash","amount":100},{"method":"network","amount":100}]'::jsonb) $$,
  '42501', NULL, 'staff who may not take a payment are refused');
RESET ROLE;

-- 29-30: no open shift: refused; a new order with a deposit in parts is saved and the deposit left.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-000000000003"}';
SELECT throws_ok($$ SELECT public.record_order_payment_split(gen_random_uuid(), '17a70000-0000-4000-8000-00000000000b',
  '[{"method":"cash","amount":100},{"method":"network","amount":100}]'::jsonb) $$,
  '22023', NULL, 'without an open shift the payment is refused');
SELECT is((public.create_tailoring_order('17a70000-0000-4000-8000-000000000011'::uuid,
  '{"customer_id":"e7a70000-0000-4000-8000-000000000001","paid_amount":300,"payment_method":"network",
    "payment_parts":[{"method":"cash","amount":100},{"method":"network","amount":200}]}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":575}]'::jsonb))->>'deposit_skipped',
  'true', 'without an open shift the order is saved and its deposit left for later');
RESET ROLE;

-- 31-33: the shift's close: cash in cash, network in network.
-- Cash 200 + 40 + 100 + 50 + 50 = 440; network 375 + 60 + 200 + 50 = 685.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-000000000001"}';
CREATE TEMP TABLE r ON COMMIT DROP AS
SELECT public.close_shift('37a70000-0000-4000-8000-000000000001'::uuid,
                          '57a70000-0000-4000-8000-000000000001'::uuid, 440, NULL) AS res;
RESET ROLE;
SELECT is((SELECT (res->'totals'->>'cash')::numeric FROM r), 440::numeric, 'the shift''s cash is every cash part');
SELECT is((SELECT (res->'totals'->>'card')::numeric FROM r), 685::numeric, 'the shift''s network is every network part');
SELECT is((SELECT (res->>'expected_cash')::numeric FROM r), 440::numeric, 'the drawer expects the cash parts only');

SELECT * FROM finish();
ROLLBACK;
