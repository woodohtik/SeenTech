-- seen-split-payment-task.md, phase 3: «نقدي + شبكة» at the till (create_pos_sale) and in a quote's deposit
-- (convert_quote_to_order), with the rules of record_order_payment_split: one to three parts, each above zero,
-- each a different way of cash, network or bank transfer, adding up to what is paid now to the halala. Each part
-- is its own payments row on the same shift and invoice; the order's way is the larger part's (equal: cash).
-- Without payment_parts, both work as before.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/split_payment_pos_quote_test.sql
BEGIN;
SELECT plan(22);

SET session_replication_role = replica;
-- The till's shop: a cashier with an open shift (as in create_pos_sale_permission_checks_test.sql).
INSERT INTO public.tenants (id, name, owner_email, phone)
VALUES ('a5000000-0000-4000-8000-000000000001', 'Split Till Shop', 'split-till@example.invalid', '0500050001');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status) VALUES
  ('a5000000-0000-4000-8000-000000000011', 'a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000012',
   'Split Cashier', 'split-cashier@example.invalid', 'cashier', NULL, 'active');
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status) VALUES
  ('a5000000-0000-4000-8000-000000000021', 'a5000000-0000-4000-8000-000000000001', NULL,
   'a5000000-0000-4000-8000-000000000011', 'Split Cashier', 0, 'open');
-- The quote's shop (as in quote_convert_delivery_test.sql).
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('b5000000-0000-4000-8000-000000000001', 'Split Quote Shop', 'split-quote@example.invalid', '0500050002', 'active', true, 'furniture');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b5000000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('b5000000-0000-4000-8000-000000000011', 'b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000012',
   'Owner', 'split-quote-own@example.invalid', 'owner', NULL, 'active', 'b5000000-0000-4000-8000-000000000002');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('b5000000-0000-4000-8000-000000000031', 'b5000000-0000-4000-8000-000000000001', 'عميل العرض', '0500050003');
INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status) VALUES
  ('b5000000-0000-4000-8000-000000000021', 'b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000011', 'Owner', 0, 'open');
INSERT INTO public.quotes (id, tenant_id, customer_id, customer_name, status, quote_number, deposit_percent) VALUES
  ('b5000000-0000-4000-8000-000000000041', 'b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000031', 'عميل العرض', 'approved', 1, 30),
  ('b5000000-0000-4000-8000-000000000042', 'b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000031', 'عميل العرض', 'approved', 2, 30),
  ('b5000000-0000-4000-8000-000000000043', 'b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000031', 'عميل العرض', 'approved', 3, 30);
INSERT INTO public.quote_lines (quote_id, tenant_id, option_key, kind, garment_type, name, quantity, price, sort) VALUES
  ('b5000000-0000-4000-8000-000000000041', 'b5000000-0000-4000-8000-000000000001', NULL, 'piece', 'كنب', 'كنب', 1, 400, 1),
  ('b5000000-0000-4000-8000-000000000042', 'b5000000-0000-4000-8000-000000000001', NULL, 'piece', 'كنب', 'كنب', 1, 400, 1),
  ('b5000000-0000-4000-8000-000000000043', 'b5000000-0000-4000-8000-000000000001', NULL, 'piece', 'كنب', 'كنب', 1, 400, 1);
SET session_replication_role = DEFAULT;

-- A sale of one custom piece at 100, with `paid` and `extra` merged into p_order.
CREATE FUNCTION pg_temp.sale(op uuid, extra jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.create_pos_sale(op,
    jsonb_build_object('shift_id', 'a5000000-0000-4000-8000-000000000021', 'customer_name', 'Walk-in', 'status', 'ready',
                       'payment_method', 'cash', 'paid_amount', 100, 'delivery_date', now()::text) || extra,
    jsonb_build_array(jsonb_build_object('type', 'custom', 'price', 100, 'quantity', 1)), '{}'::jsonb)
$$;
-- The order a sale made: create_pos_sale returns its id.
CREATE TABLE pg_temp.sold (name text, order_id uuid);
CREATE FUNCTION pg_temp.ways(o uuid) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(method::text || ' ' || amount::text, ' ' ORDER BY method::text) FROM public.payments WHERE order_id = o
$$;
GRANT ALL ON pg_temp.sold TO authenticated;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a5000000-0000-4000-8000-000000000012"}';

-- 1. 100 paid as 40 cash + 60 network; the till sent 'cash', the server takes the larger part's way.
SELECT lives_ok($$
  INSERT INTO pg_temp.sold SELECT 'split', ((pg_temp.sale('a5100000-0000-4000-8000-000000000001',
    '{"payment_parts":[{"method":"cash","amount":40},{"method":"network","amount":60}]}'::jsonb))->>'order_id')::uuid
$$, 'the till takes 40 cash + 60 network in one sale');
RESET ROLE;
SELECT is(pg_temp.ways((SELECT order_id FROM pg_temp.sold WHERE name = 'split')), 'cash 40.00 network 60.00', 'a payments row for each part');
SELECT is((SELECT count(DISTINCT shift_id)::int || ' ' || count(DISTINCT invoice_id)::int || ' ' || count(invoice_id)::int FROM public.payments
            WHERE order_id = (SELECT order_id FROM pg_temp.sold WHERE name = 'split')), '1 1 2', 'both on the same shift and the same invoice');
SELECT is((SELECT shift_id FROM public.payments WHERE order_id = (SELECT order_id FROM pg_temp.sold WHERE name = 'split') LIMIT 1),
  'a5000000-0000-4000-8000-000000000021'::uuid, 'the cashier''s open shift');
SELECT is((SELECT payment_method::text || ' ' || paid_amount::text FROM public.orders WHERE id = (SELECT order_id FROM pg_temp.sold WHERE name = 'split')),
  'network 100.00', 'the order''s way is the larger part''s, and its paid amount the sum');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a5000000-0000-4000-8000-000000000012"}';
-- 2. The rules.
SELECT throws_ok($$ SELECT pg_temp.sale('a5100000-0000-4000-8000-000000000002',
    '{"payment_parts":[{"method":"cash","amount":40},{"method":"network","amount":50}]}'::jsonb) $$,
  '22023', NULL, 'parts that do not add up to what is paid are refused');
SELECT throws_ok($$ SELECT pg_temp.sale('a5100000-0000-4000-8000-000000000003',
    '{"payment_parts":[{"method":"cash","amount":40},{"method":"cash","amount":60}]}'::jsonb) $$,
  '22023', NULL, 'the same way twice is refused');
SELECT throws_ok($$ SELECT pg_temp.sale('a5100000-0000-4000-8000-000000000004',
    '{"payment_parts":[{"method":"cash","amount":0},{"method":"network","amount":100}]}'::jsonb) $$,
  '22023', NULL, 'a part of zero is refused');
SELECT throws_ok($$ SELECT pg_temp.sale('a5100000-0000-4000-8000-000000000005',
    '{"payment_parts":[{"method":"partial","amount":40},{"method":"network","amount":60}]}'::jsonb) $$,
  '22023', NULL, 'a way that is not cash, network or bank transfer is refused');
SELECT throws_ok($$ SELECT pg_temp.sale('a5100000-0000-4000-8000-000000000006',
    '{"payment_parts":[{"method":"cash","amount":"40"},{"method":"network","amount":60}]}'::jsonb) $$,
  '22023', NULL, 'an amount written as text is refused');
SELECT throws_ok($$ SELECT pg_temp.sale('a5100000-0000-4000-8000-000000000007',
    '{"payment_parts":[]}'::jsonb) $$,
  '22023', NULL, 'no parts is refused');

-- 3. On credit («آجل»), 60 paid now as 20 cash + 40 network: the order stays partial.
SELECT lives_ok($$
  INSERT INTO pg_temp.sold SELECT 'partial', ((pg_temp.sale('a5100000-0000-4000-8000-000000000008',
    '{"payment_method":"partial","paid_amount":60,"payment_parts":[{"method":"cash","amount":20},{"method":"network","amount":40}]}'::jsonb))->>'order_id')::uuid
$$, 'a sale on credit takes what is paid now in parts');
-- 4. Without parts: one row, the way sent, as before.
SELECT lives_ok($$
  INSERT INTO pg_temp.sold SELECT 'plain', ((pg_temp.sale('a5100000-0000-4000-8000-000000000009', '{"payment_method":"network"}'::jsonb))->>'order_id')::uuid
$$, 'a sale without parts');
RESET ROLE;
SELECT is((SELECT payment_method::text || ' ' || pg_temp.ways(id) FROM public.orders WHERE id = (SELECT order_id FROM pg_temp.sold WHERE name = 'partial')),
  'partial cash 20.00 network 40.00', 'on credit: the order stays partial, the two parts are paid');
SELECT is((SELECT payment_method::text || ' ' || pg_temp.ways(id) || ' ' || (SELECT notes FROM public.payments WHERE order_id = o.id) FROM public.orders o
            WHERE id = (SELECT order_id FROM pg_temp.sold WHERE name = 'plain')),
  'network network 100.00 بيع نقطة البيع', 'without parts: one row of the way sent, as before');

-- 5. A quote's deposit in parts: 120 as 50 cash + 70 network.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"b5000000-0000-4000-8000-000000000012"}';
SELECT lives_ok($$
  SELECT public.convert_quote_to_order('b5000000-0000-4000-8000-000000000041', 'b5100000-0000-4000-8000-000000000001', 120,
    '2026-12-20T12:00:00+03'::timestamptz, 'cash', '[{"method":"cash","amount":50},{"method":"network","amount":70}]'::jsonb)
$$, 'the quote becomes an order with a deposit in parts');
SELECT throws_ok($$
  SELECT public.convert_quote_to_order('b5000000-0000-4000-8000-000000000042', 'b5100000-0000-4000-8000-000000000002', 120,
    '2026-12-20T12:00:00+03'::timestamptz, 'cash', '[{"method":"cash","amount":50},{"method":"network","amount":60}]'::jsonb)
$$, '22023', NULL, 'parts that do not add up to the deposit are refused');
-- The call the app made before this phase, by name (PostgREST): one function answers it, cash or the way sent.
SELECT lives_ok($$
  SELECT public.convert_quote_to_order(p_quote_id => 'b5000000-0000-4000-8000-000000000043', p_operation_id => 'b5100000-0000-4000-8000-000000000003',
    p_paid => 120, p_delivery_date => '2026-12-20T12:00:00+03'::timestamptz, p_payment_method => 'bank_transfer')
$$, 'the five-argument call by name still converts');
RESET ROLE;
SELECT is(pg_temp.ways('b5100000-0000-4000-8000-000000000001'), 'cash 50.00 network 70.00', 'the deposit is two rows');
SELECT is((SELECT payment_method::text || ' ' || paid_amount::text FROM public.orders WHERE id = 'b5100000-0000-4000-8000-000000000001'),
  'network 120.00', 'the order''s way is the larger part''s');
SELECT is(pg_temp.ways('b5100000-0000-4000-8000-000000000003'), 'bank_transfer 120.00', 'without parts: one row of the way sent');
SELECT is((SELECT count(*)::int FROM pg_proc WHERE proname = 'convert_quote_to_order' AND pronamespace = 'public'::regnamespace),
  1, 'one convert_quote_to_order, so a call by name is never ambiguous');

SELECT * FROM finish();
ROLLBACK;
