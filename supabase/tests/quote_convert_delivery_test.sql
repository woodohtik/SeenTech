-- seen-live-audit-round4-2026-12-03-task.md, M4: turning an approved quote
-- into an order set its delivery date to the moment of the conversion (the
-- order was late from its first minute) and always took the deposit as cash.
-- convert_quote_to_order now takes the delivery date and the payment method.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/quote_convert_delivery_test.sql
BEGIN;
SELECT plan(5);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ab400000-0000-4000-8000-000000000001', 'Quote Convert Shop', 'qcv-shop@example.invalid', '0500040001', 'active', true, 'furniture');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bb400000-0000-4000-8000-000000000001', 'ab400000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cb400000-0000-4000-8000-000000000001', 'ab400000-0000-4000-8000-000000000001', 'db400000-0000-4000-8000-000000000001',
   'Owner', 'qcv-own@example.invalid', 'owner', NULL, 'active', 'bb400000-0000-4000-8000-000000000001');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('eb400000-0000-4000-8000-000000000001', 'ab400000-0000-4000-8000-000000000001', 'عميل التحويل', '0500040003');
-- The deposit goes to the caller's open shift (create_tailoring_order).
INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status) VALUES
  ('fb400000-0000-4000-8000-000000000001', 'ab400000-0000-4000-8000-000000000001', 'cb400000-0000-4000-8000-000000000001', 'Owner', 0, 'open');
INSERT INTO public.quotes (id, tenant_id, customer_id, customer_name, status, quote_number, deposit_percent) VALUES
  ('9c400000-0000-4000-8000-000000000001', 'ab400000-0000-4000-8000-000000000001', 'eb400000-0000-4000-8000-000000000001', 'عميل التحويل', 'approved', 1, 30),
  ('9c400000-0000-4000-8000-000000000002', 'ab400000-0000-4000-8000-000000000001', 'eb400000-0000-4000-8000-000000000001', 'عميل التحويل', 'approved', 2, 30);
INSERT INTO public.quote_lines (quote_id, tenant_id, option_key, kind, garment_type, name, quantity, price, sort) VALUES
  ('9c400000-0000-4000-8000-000000000001', 'ab400000-0000-4000-8000-000000000001', NULL, 'piece', 'كنب', 'كنب', 1, 400, 1),
  ('9c400000-0000-4000-8000-000000000002', 'ab400000-0000-4000-8000-000000000001', NULL, 'piece', 'كنب', 'كنب', 1, 400, 1);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"db400000-0000-4000-8000-000000000001"}';

SELECT lives_ok($$
  SELECT public.convert_quote_to_order('9c400000-0000-4000-8000-000000000001', '9d400000-0000-4000-8000-000000000001', 120,
                                       '2026-12-20T12:00:00+03'::timestamptz, 'bank_transfer')
$$, 'the quote becomes an order with a delivery date and a payment method');
RESET ROLE;

SELECT is((SELECT delivery_date FROM public.orders WHERE id = '9d400000-0000-4000-8000-000000000001'),
  '2026-12-20T12:00:00+03'::timestamptz, 'the order keeps the delivery date chosen');
SELECT is((SELECT method::text FROM public.payments WHERE order_id = '9d400000-0000-4000-8000-000000000001'),
  'bank_transfer', 'the deposit is recorded with the method chosen');

-- The old call (no date, no method) still works: cash, as before.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"db400000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.convert_quote_to_order('9c400000-0000-4000-8000-000000000002', '9d400000-0000-4000-8000-000000000002', 120)
$$, 'the three-argument call still converts');
RESET ROLE;
SELECT is((SELECT method::text FROM public.payments WHERE order_id = '9d400000-0000-4000-8000-000000000002'),
  'cash', 'without a method the deposit is cash, as before');

SELECT * FROM finish();
ROLLBACK;
