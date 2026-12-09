-- seen-order-invoice-partial-payment-task.md, phase 2 (Q1): the simplified tax invoice is issued as soon as any
-- amount is received, for the order's whole value, showing what is paid and what is left. Later payments move
-- the same invoice's paid amount; its number stays. Nothing paid: no invoice until the first payment or the
-- delivery. A cancelled order keeps the credit note path. A shop that is not tax registered gets no invoice.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts (supabase test db --linked needs Docker).
BEGIN;
SELECT plan(14);

SET session_replication_role = replica;

INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, vat_number, is_tax_enabled, default_tax_rate, tax_settings) VALUES
  ('a9e10000-0000-4000-8000-000000000001', 'Deposit Invoice Shop', 'dep-shop@example.invalid', '0500019001', 'active', true, 'mens_tailoring',
   '300000000000003', true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}'),
  ('a9e10000-0000-4000-8000-000000000002', 'No Tax Shop', 'notax-shop@example.invalid', '0500019002', 'active', true, 'mens_tailoring',
   NULL, false, 0, '{"enabled":false}');

INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b9e10000-0000-4000-8000-000000000001', 'a9e10000-0000-4000-8000-000000000001', 'Main', 'Test', true),
  ('b9e10000-0000-4000-8000-000000000002', 'a9e10000-0000-4000-8000-000000000002', 'Main', 'Test', true);

INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c9e10000-0000-4000-8000-000000000001', 'a9e10000-0000-4000-8000-000000000001', 'd9e10000-0000-4000-8000-000000000001',
   'Owner', 'dep-owner@example.invalid', 'owner', NULL, 'active', 'b9e10000-0000-4000-8000-000000000001'),
  ('c9e10000-0000-4000-8000-000000000002', 'a9e10000-0000-4000-8000-000000000002', 'd9e10000-0000-4000-8000-000000000002',
   'Owner', 'notax-owner@example.invalid', 'owner', NULL, 'active', 'b9e10000-0000-4000-8000-000000000002');

INSERT INTO public.customers (id, tenant_id, name, phone, measurements) VALUES
  ('e9e10000-0000-4000-8000-000000000001', 'a9e10000-0000-4000-8000-000000000001', 'Deposit Customer', '0500019011', '{}'::jsonb),
  ('e9e10000-0000-4000-8000-000000000002', 'a9e10000-0000-4000-8000-000000000002', 'No Tax Customer', '0500019012', '{}'::jsonb);

INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status) VALUES
  ('59e10000-0000-4000-8000-000000000001', 'a9e10000-0000-4000-8000-000000000001', 'b9e10000-0000-4000-8000-000000000001',
   'c9e10000-0000-4000-8000-000000000001', 'Owner', 0, 'open'),
  ('59e10000-0000-4000-8000-000000000002', 'a9e10000-0000-4000-8000-000000000002', 'b9e10000-0000-4000-8000-000000000002',
   'c9e10000-0000-4000-8000-000000000002', 'Owner', 0, 'open');

SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d9e10000-0000-4000-8000-000000000001"}';

-- An order of 100 with a deposit of 30, cash, while the shift is open.
SELECT public.create_tailoring_order('19e10000-0000-4000-8000-000000000001'::uuid,
  '{"customer_id":"e9e10000-0000-4000-8000-000000000001","paid_amount":30,"payment_method":"cash"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);
CREATE TEMP TABLE t_dep ON COMMIT DROP AS
  SELECT o.id AS order_id FROM public.orders o
   WHERE o.tenant_id = 'a9e10000-0000-4000-8000-000000000001' AND o.paid_amount = 30;

-- 1-3: one invoice, for the whole 100, paid 30, left 70.
SELECT is((SELECT count(*)::int FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_dep)), 1,
  'a deposit of 30 issues one tax invoice');
SELECT is((SELECT total_amount FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_dep)), 100::numeric,
  'the invoice is for the order''s whole value, 100');
SELECT is((SELECT paid_amount FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_dep)), 30::numeric,
  'the invoice shows the 30 paid');
-- 4: the deposit's payment is cash, on the open shift, against that invoice.
SELECT is((SELECT method::text || '|' || (shift_id = '59e10000-0000-4000-8000-000000000001')::text || '|' || (invoice_id IS NOT NULL)::text
             FROM public.payments WHERE order_id = (SELECT order_id FROM t_dep)), 'cash|true|true',
  'the deposit is a cash payment on the shift, tied to the invoice');

CREATE TEMP TABLE t_inv ON COMMIT DROP AS
  SELECT id, invoice_number FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_dep);

-- 5-7: the 70 left, paid later: the same invoice and number, now paid 100.
SELECT lives_ok(format($$ SELECT public.record_order_payment('19e10000-0000-4000-8000-000000000002'::uuid, %L::uuid, 70, 'cash') $$,
  (SELECT order_id FROM t_dep)), 'the 70 left is paid');
SELECT is((SELECT array_agg(id::text || invoice_number) FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_dep)),
  (SELECT array_agg(id::text || invoice_number) FROM t_inv), 'still the one invoice, with the same number');
SELECT is((SELECT paid_amount FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_dep)), 100::numeric,
  'the invoice now shows 100 paid');

-- 8-10: nothing paid: no invoice, and none can be issued by hand until a payment or the delivery.
SELECT public.create_tailoring_order('19e10000-0000-4000-8000-000000000003'::uuid,
  '{"customer_id":"e9e10000-0000-4000-8000-000000000001","paid_amount":0,"payment_method":"cash_on_delivery"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);
CREATE TEMP TABLE t_none ON COMMIT DROP AS
  SELECT o.id AS order_id FROM public.orders o
   WHERE o.tenant_id = 'a9e10000-0000-4000-8000-000000000001' AND o.paid_amount = 0;
SELECT is((SELECT count(*)::int FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_none)), 0,
  'an order with nothing paid has no invoice');
SELECT throws_matching(format($$ SELECT public.issue_tax_invoice_for_order('19e10000-0000-4000-8000-000000000004'::uuid, %L::uuid) $$,
  (SELECT order_id FROM t_none)), 'لا يمكن إصدار فاتورة',
  'an order with nothing paid and not delivered cannot be invoiced by hand');
SELECT public.record_order_payment('19e10000-0000-4000-8000-000000000005'::uuid, (SELECT order_id FROM t_none), 10, 'network');
SELECT is((SELECT paid_amount FROM public.tax_invoices WHERE order_id = (SELECT order_id FROM t_none)), 10::numeric,
  'its first payment, 10 by network, issues the invoice');

-- 11-12: cancelling an invoiced order with a deposit goes through the credit note, as before.
SELECT public.create_tailoring_order('19e10000-0000-4000-8000-000000000006'::uuid,
  '{"customer_id":"e9e10000-0000-4000-8000-000000000001","paid_amount":25,"payment_method":"cash"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);
CREATE TEMP TABLE t_cancel ON COMMIT DROP AS
  SELECT o.id AS order_id FROM public.orders o
   WHERE o.tenant_id = 'a9e10000-0000-4000-8000-000000000001' AND o.paid_amount = 25;
SELECT is((SELECT (public.cancel_order('19e10000-0000-4000-8000-000000000007'::uuid, (SELECT order_id FROM t_cancel), 'العميل ألغى', 'cash'))->>'credit_note'),
  'true', 'cancelling the invoiced order issues a credit note');
SELECT is((SELECT refunded_amount FROM public.sales_returns WHERE order_id = (SELECT order_id FROM t_cancel)), 25::numeric,
  'the credit note gives back the 25 paid');

-- 13-14: a shop that is not tax registered: a deposit issues nothing.
SET LOCAL request.jwt.claims = '{"sub":"d9e10000-0000-4000-8000-000000000002"}';
SELECT lives_ok($$ SELECT public.create_tailoring_order('19e10000-0000-4000-8000-000000000008'::uuid,
  '{"customer_id":"e9e10000-0000-4000-8000-000000000002","paid_amount":30,"payment_method":"cash"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb) $$,
  'a shop with no tax takes a deposit');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.tax_invoices WHERE tenant_id = 'a9e10000-0000-4000-8000-000000000002'), 0,
  'and issues no tax invoice');

SELECT * FROM finish();
ROLLBACK;
