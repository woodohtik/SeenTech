-- seen-simplified-invoice-no-trn-task.md, phase 1: the VAT number is optional.
-- A shop with tax on and no number sells and invoices: 15% out of the price
-- (inclusive), a QR whose field 2 (the VAT number) is empty, no ICV and never
-- sent to ZATCA (Q4). A shop without a trade name is still refused. A shop with
-- a number is as before. A new shop starts with tax on, 15%, inclusive (Q2).
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/tax_without_trn_test.sql
BEGIN;
SELECT plan(20);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, vat_number, is_tax_enabled, default_tax_rate, tax_settings) VALUES
  ('a7a70000-0000-4000-8000-000000000001', 'بدون رقم', 'tw-1@example.invalid', '0500017101', 'active', true, 'mens_tailoring', NULL, true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}'),
  ('a7a70000-0000-4000-8000-000000000002', 'له رقم', 'tw-2@example.invalid', '0500017102', 'active', true, 'mens_tailoring', '300000000000003', true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}'),
  ('a7a70000-0000-4000-8000-000000000003', '', 'tw-3@example.invalid', '0500017103', 'active', true, 'mens_tailoring', NULL, true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}'),
  ('a7a70000-0000-4000-8000-000000000004', 'بلا إعدادات', 'tw-4@example.invalid', '0500017104', 'active', true, 'mens_tailoring', NULL, true, 15, NULL);
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b7a70000-0000-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'Main', 'x', true),
  ('b7a70000-0000-4000-8000-000000000002', 'a7a70000-0000-4000-8000-000000000002', 'Main', 'x', true),
  ('b7a70000-0000-4000-8000-000000000003', 'a7a70000-0000-4000-8000-000000000003', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c7a70000-0000-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'd7a70000-0000-4000-8000-000000000001', 'Owner', 'tw-o1@example.invalid', 'owner', NULL, 'active', 'b7a70000-0000-4000-8000-000000000001'),
  ('c7a70000-0000-4000-8000-000000000002', 'a7a70000-0000-4000-8000-000000000002', 'd7a70000-0000-4000-8000-000000000002', 'Owner', 'tw-o2@example.invalid', 'owner', NULL, 'active', 'b7a70000-0000-4000-8000-000000000002'),
  ('c7a70000-0000-4000-8000-000000000003', 'a7a70000-0000-4000-8000-000000000003', 'd7a70000-0000-4000-8000-000000000003', 'Owner', 'tw-o3@example.invalid', 'owner', NULL, 'active', 'b7a70000-0000-4000-8000-000000000003');
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('e7a70000-0000-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'b7a70000-0000-4000-8000-000000000001', 'c7a70000-0000-4000-8000-000000000001', 'Owner', 0, 'open', now()),
  ('e7a70000-0000-4000-8000-000000000002', 'a7a70000-0000-4000-8000-000000000002', 'b7a70000-0000-4000-8000-000000000002', 'c7a70000-0000-4000-8000-000000000002', 'Owner', 0, 'open', now()),
  ('e7a70000-0000-4000-8000-000000000003', 'a7a70000-0000-4000-8000-000000000003', 'b7a70000-0000-4000-8000-000000000003', 'c7a70000-0000-4000-8000-000000000003', 'Owner', 0, 'open', now());
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, tax_type) VALUES
  ('f7a70000-0000-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'شماغ', 'accessories', 'accessories', 'piece', 'piece', 1, 'TW-1', 115, 'inclusive'),
  ('f7a70000-0000-4000-8000-000000000002', 'a7a70000-0000-4000-8000-000000000002', 'شماغ', 'accessories', 'accessories', 'piece', 'piece', 1, 'TW-2', 115, 'inclusive'),
  ('f7a70000-0000-4000-8000-000000000003', 'a7a70000-0000-4000-8000-000000000003', 'شماغ', 'accessories', 'accessories', 'piece', 'piece', 1, 'TW-3', 115, 'inclusive');
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  ('a7a70000-0000-4000-8000-000000000001', 'b7a70000-0000-4000-8000-000000000001', 'f7a70000-0000-4000-8000-000000000001', 10),
  ('a7a70000-0000-4000-8000-000000000002', 'b7a70000-0000-4000-8000-000000000002', 'f7a70000-0000-4000-8000-000000000002', 10),
  ('a7a70000-0000-4000-8000-000000000003', 'b7a70000-0000-4000-8000-000000000003', 'f7a70000-0000-4000-8000-000000000003', 10);
SET session_replication_role = DEFAULT;

-- The QR's field n (TLV: tag, length, value), read back from the base64.
CREATE FUNCTION pg_temp.qr_field(p_qr text, p_tag int) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE b bytea := decode(p_qr, 'base64'); i int := 0; t int; l int;
BEGIN
  WHILE i < length(b) LOOP
    t := get_byte(b, i); l := get_byte(b, i + 1);
    IF t = p_tag THEN RETURN convert_from(substring(b FROM i + 3 FOR l), 'UTF8'); END IF;
    i := i + 2 + l;
  END LOOP;
  RETURN NULL;
END $f$;

-- 1) The shop without a number sells 115.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-000000000001"}';
SELECT lives_ok($q$SELECT public.create_pos_sale('97a70000-0000-4000-8000-000000000001'::uuid,
  jsonb_build_object('shift_id', 'e7a70000-0000-4000-8000-000000000001', 'customer_name', 'عميل نقدي', 'status', 'delivered', 'payment_method', 'cash', 'paid_amount', 115, 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"f7a70000-0000-4000-8000-000000000001","name":"شماغ","quantity":1,"price":115}]'::jsonb, '{}'::jsonb)$q$,
  'tax on and no VAT number: the sale goes through');
RESET ROLE;
SELECT is((SELECT total_amount::text || '|' || tax_amount::text FROM public.orders WHERE id = '97a70000-0000-4000-8000-000000000001'),
  '115.00|15.00', 'the customer pays 115, and 15 of it is the 15% tax');
SELECT is((SELECT count(*)::int FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000001'), 1, 'its simplified tax invoice is issued');
SELECT is((SELECT tax_amount FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000001'), 15.00::numeric, 'with the tax on it');
SELECT isnt((SELECT qr_payload FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000001'), NULL, 'and a QR');
SELECT is((SELECT pg_temp.qr_field(qr_payload, 2) FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000001'), '', 'whose field 2 (the VAT number) is empty');
SELECT is((SELECT pg_temp.qr_field(qr_payload, 1) || '|' || pg_temp.qr_field(qr_payload, 4) || '|' || pg_temp.qr_field(qr_payload, 5) FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000001'),
  'بدون رقم|115.00|15.00', 'and the other fields read back: the name, the total, the tax');
SELECT is((SELECT icv FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000001'), NULL::bigint, 'it takes no ICV (Q4)');
SELECT is((SELECT zatca_status FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000001'), 'no_trn', 'and is marked never to be sent');

-- 2) A shop without a trade name is still refused.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-000000000003"}';
SELECT throws_ok($q$SELECT public.create_pos_sale('97a70000-0000-4000-8000-000000000003'::uuid,
  jsonb_build_object('shift_id', 'e7a70000-0000-4000-8000-000000000003', 'customer_name', 'عميل نقدي', 'status', 'delivered', 'payment_method', 'cash', 'paid_amount', 115, 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"f7a70000-0000-4000-8000-000000000003","name":"شماغ","quantity":1,"price":115}]'::jsonb, '{}'::jsonb)$q$,
  '22023', 'أكمل الاسم التجاري في الإعدادات قبل إصدار أي فاتورة', 'no trade name: refused');
RESET ROLE;

-- 3) A shop with its number: as before.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-000000000002"}';
SELECT lives_ok($q$SELECT public.create_pos_sale('97a70000-0000-4000-8000-000000000002'::uuid,
  jsonb_build_object('shift_id', 'e7a70000-0000-4000-8000-000000000002', 'customer_name', 'عميل نقدي', 'status', 'delivered', 'payment_method', 'cash', 'paid_amount', 115, 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"f7a70000-0000-4000-8000-000000000002","name":"شماغ","quantity":1,"price":115}]'::jsonb, '{}'::jsonb)$q$,
  'a shop with a VAT number sells as before');
RESET ROLE;
SELECT is((SELECT total_amount::text || '|' || tax_amount::text FROM public.orders WHERE id = '97a70000-0000-4000-8000-000000000002'), '115.00|15.00', 'the same 115 and 15');
SELECT is((SELECT pg_temp.qr_field(qr_payload, 2) FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000002'), '300000000000003', 'its QR carries its number');
SELECT isnt((SELECT icv FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000002'), NULL::bigint, 'it takes its ICV in the chain');
SELECT is((SELECT zatca_status FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000002'), 'not_applicable', 'and waits to be sent as before');

-- 4) Tax rules: with no «enabled» written, tax follows the shop's switch, not its number.
SELECT is((SELECT enabled FROM public.tenant_tax_rules('a7a70000-0000-4000-8000-000000000004')), true, 'tax on without a number and without settings: on');

-- 5) The tax invoice of an order (paid), for the shop without a number.
SET session_replication_role = replica;
INSERT INTO public.orders (id, tenant_id, branch_id, customer_name, order_number, status, payment_method, total_amount, paid_amount, tax_rate, tax_amount, order_date, delivery_date)
VALUES ('97a70000-0000-4000-8000-000000000009', 'a7a70000-0000-4000-8000-000000000001', 'b7a70000-0000-4000-8000-000000000001', 'زبون', 9009, 'delivered', 'cash', 230, 230, 0.15, 30, now(), now());
SET session_replication_role = DEFAULT;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-000000000001"}';
SELECT lives_ok($q$SELECT public.issue_tax_invoice_for_order('97a70000-0000-4000-8000-0000000000a9'::uuid, '97a70000-0000-4000-8000-000000000009'::uuid)$q$,
  'an order''s tax invoice without a number is issued');
RESET ROLE;
SELECT is((SELECT pg_temp.qr_field(qr_payload, 2) || '|' || pg_temp.qr_field(qr_payload, 5) || '|' || zatca_status FROM public.tax_invoices WHERE order_id = '97a70000-0000-4000-8000-000000000009'),
  '|30.00|no_trn', 'with its QR (field 2 empty, the tax 30), never sent');

-- 6) A new shop starts with tax on, 15%, inclusive (Q2).
SET LOCAL request.jwt.claims = '{"sub":"d7a70000-0000-4000-8000-0000000000f1","email":"tw-new@example.invalid"}';
SELECT lives_ok($q$SELECT public.complete_onboarding('{"shopName":"محل جديد","taxStatus":"unregistered","vertical":"mens_tailoring"}'::jsonb)$q$,
  'a new shop is set up without a number');
SELECT is((SELECT is_tax_enabled::text || '|' || default_tax_rate::text || '|' || (tax_settings->>'tailoringTaxType') FROM public.tenants WHERE owner_uid = 'd7a70000-0000-4000-8000-0000000000f1'),
  'true|15|inclusive', 'its tax is on at 15%, inclusive');

SELECT * FROM finish();
ROLLBACK;
