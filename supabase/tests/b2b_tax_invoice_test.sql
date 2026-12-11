-- seen-b2b-tax-invoice-official-task.md, phases 1 and 3: the national address,
-- the CR and the bank are saved; a tax invoice for a business is never issued
-- under a wrong VAT number (the shop's, Q5, or the buyer's) or without the
-- buyer's national address (Q2) -- at the POS, at a later issue, and at the
-- automatic one (which records why in the order's history instead).
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/b2b_tax_invoice_test.sql
BEGIN;
SELECT plan(23);

-- 1-9: the helpers.
SELECT ok(public.app_is_valid_saudi_vat('302643542762553'), '302643542762553 is a valid VAT number');
SELECT ok(NOT public.app_is_valid_saudi_vat('15484665644541'), '15484665644541 (14 digits, INV-144) is not');
SELECT ok(NOT public.app_is_valid_saudi_vat('300000000000004'), '300000000000004 (not ending with 3) is not');
SELECT ok(NOT public.app_is_valid_saudi_vat(NULL), 'no VAT number is not valid');
SELECT ok(public.app_national_address_complete(
  '{"building_number":"3311","street":"العليا","district":"الورود","city":"الرياض","postal_code":"12252"}'::jsonb),
  'a national address with its five parts is complete');
SELECT ok(NOT public.app_national_address_complete('{"building_number":"3311","street":"العليا","district":" ","city":"الرياض","postal_code":"12252"}'::jsonb),
  'a blank district is not');
SELECT ok(NOT public.app_national_address_complete(NULL), 'no address is not');
SELECT is(public.app_invoice_notes_meta('__INVOICE_EXT_METADATA__:{"is_b2b":true,"b2b_address":{"city":"الرياض"}}')->'b2b_address'->>'city', 'الرياض',
  'the invoice notes'' JSON is read');
SELECT is(public.app_invoice_notes_meta('__INVOICE_EXT_METADATA__:{broken'), '{}'::jsonb, 'broken notes read as nothing, not an error');

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, vat_number, is_tax_enabled, default_tax_rate, tax_settings) VALUES
  ('a2b10000-0000-4000-8000-000000000001', 'B2B Shop', 'b2b-shop@example.invalid', '0500021001', 'active', true, 'mens_tailoring',
   '300000000000003', true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}'),
  ('a2b10000-0000-4000-8000-000000000002', 'Short VAT Shop', 'b2b-short@example.invalid', '0500021002', 'active', true, 'mens_tailoring',
   '15484665644541', true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b2b10000-0000-4000-8000-000000000001', 'a2b10000-0000-4000-8000-000000000001', 'Main', 'x', true),
  ('b2b10000-0000-4000-8000-000000000002', 'a2b10000-0000-4000-8000-000000000002', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c2b10000-0000-4000-8000-000000000001', 'a2b10000-0000-4000-8000-000000000001', 'd2b10000-0000-4000-8000-000000000001', 'Owner', 'b2b-own@example.invalid', 'owner', NULL, 'active', 'b2b10000-0000-4000-8000-000000000001'),
  ('c2b10000-0000-4000-8000-000000000002', 'a2b10000-0000-4000-8000-000000000002', 'd2b10000-0000-4000-8000-000000000002', 'Owner', 'b2b-own2@example.invalid', 'owner', NULL, 'active', 'b2b10000-0000-4000-8000-000000000002');
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('52b10000-0000-4000-8000-000000000001', 'a2b10000-0000-4000-8000-000000000001', 'b2b10000-0000-4000-8000-000000000001', 'c2b10000-0000-4000-8000-000000000001', 'Owner', 0, 'open', now() - interval '1 hour'),
  ('52b10000-0000-4000-8000-000000000002', 'a2b10000-0000-4000-8000-000000000002', 'b2b10000-0000-4000-8000-000000000002', 'c2b10000-0000-4000-8000-000000000002', 'Owner', 0, 'open', now() - interval '1 hour');
INSERT INTO public.customers (id, tenant_id, name, phone, company_name, vat_number, measurements) VALUES
  ('e2b10000-0000-4000-8000-000000000001', 'a2b10000-0000-4000-8000-000000000001', 'سلطان', '0500021011', 'مؤسسة سلطان السهلي', '302643542762553', '{}'::jsonb);
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, tax_type) VALUES
  ('f2b10000-0000-4000-8000-000000000001', 'a2b10000-0000-4000-8000-000000000001', 'شماغ', 'accessories', 'accessories', 'piece', 'piece', 1, 'B2B-1', 100, 'inclusive'),
  ('f2b10000-0000-4000-8000-000000000002', 'a2b10000-0000-4000-8000-000000000002', 'شماغ', 'accessories', 'accessories', 'piece', 'piece', 1, 'B2B-2', 100, 'inclusive');
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  ('a2b10000-0000-4000-8000-000000000001', 'b2b10000-0000-4000-8000-000000000001', 'f2b10000-0000-4000-8000-000000000001', 50),
  ('a2b10000-0000-4000-8000-000000000002', 'b2b10000-0000-4000-8000-000000000002', 'f2b10000-0000-4000-8000-000000000002', 50);
SET session_replication_role = DEFAULT;

CREATE TEMP TABLE t_sale (k text, shop text, shift text, item text, vat text, address text);
INSERT INTO t_sale VALUES
  ('full', '1', '52b10000-0000-4000-8000-000000000001', 'f2b10000-0000-4000-8000-000000000001', '302643542762553',
   '{"building_number":"3311","street":"العليا","district":"الورود","city":"الرياض","postal_code":"12252","additional_number":"6655","country":"SA"}'),
  ('no_address', '1', '52b10000-0000-4000-8000-000000000001', 'f2b10000-0000-4000-8000-000000000001', '302643542762553', NULL),
  ('bad_buyer', '1', '52b10000-0000-4000-8000-000000000001', 'f2b10000-0000-4000-8000-000000000001', '30264354276255', NULL),
  ('short_seller', '2', '52b10000-0000-4000-8000-000000000002', 'f2b10000-0000-4000-8000-000000000002', '302643542762553', NULL);
GRANT SELECT ON t_sale TO authenticated;

CREATE FUNCTION pg_temp.b2b_sale(p_op uuid, p_k text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.create_pos_sale(p_op,
    jsonb_build_object('shift_id', s.shift, 'customer_name', 'مؤسسة سلطان السهلي', 'status', 'delivered', 'payment_method', 'cash',
                       'paid_amount', 100, 'delivery_date', now()::text),
    jsonb_build_array(jsonb_build_object('type', 'ready_made', 'item_id', s.item, 'name', 'شماغ', 'quantity', 1, 'price', 100)),
    jsonb_build_object('vat_number', s.vat, 'notes', '__INVOICE_EXT_METADATA__:' || jsonb_strip_nulls(jsonb_build_object(
      'invoice_type', 'standard_b2b', 'is_b2b', true, 'b2b_company_name', 'مؤسسة سلطان السهلي', 'b2b_cr', '1010101010',
      'b2b_address', s.address::jsonb))::text))
  FROM t_sale s WHERE s.k = p_k;
$$;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d2b10000-0000-4000-8000-000000000001"}';
-- 10-12: the POS refuses an incomplete business invoice.
SELECT throws_like($$ SELECT pg_temp.b2b_sale('92b10000-0000-4000-8000-000000000001'::uuid, 'no_address') $$,
  '%أكمل بيانات المنشأة%', 'a business sale without the buyer''s national address is refused');
SELECT throws_like($$ SELECT pg_temp.b2b_sale('92b10000-0000-4000-8000-000000000002'::uuid, 'bad_buyer') $$,
  '%الرقم الضريبي للمنشأة المشترية%', 'a business sale with a 14-digit buyer VAT number is refused');
-- 13-15: and issues a complete one, keeping the buyer with it.
SELECT lives_ok($$ SELECT pg_temp.b2b_sale('92b10000-0000-4000-8000-000000000003'::uuid, 'full') $$,
  'a business sale with the buyer''s VAT number and national address is issued');
SELECT is((SELECT vat_number FROM public.tax_invoices WHERE tenant_id = 'a2b10000-0000-4000-8000-000000000001' ORDER BY created_at DESC LIMIT 1),
  '302643542762553', 'its invoice carries the buyer''s VAT number');
SELECT is((SELECT public.app_invoice_notes_meta(notes)->'b2b_address'->>'building_number' || '|' || (public.app_invoice_notes_meta(notes)->>'b2b_cr')
             FROM public.tax_invoices WHERE tenant_id = 'a2b10000-0000-4000-8000-000000000001' ORDER BY created_at DESC LIMIT 1),
  '3311|1010101010', 'and the buyer''s address and CR, as they were at the sale');

-- 16-18: the owner saves the national address and the bank; a wrong IBAN is refused.
SELECT lives_ok($$ UPDATE public.tenants SET national_address = '{"building_number":"2468","street":"طريق الإمام سعود","district":"الرمال","city":"الرياض","postal_code":"13256"}'::jsonb,
                     iban = 'SA0380000000608010167519', bank_name = 'مصرف الراجحي'
                   WHERE id = 'a2b10000-0000-4000-8000-000000000001' $$,
  'the owner saves the shop''s national address, IBAN and bank');
SELECT is((SELECT national_address->>'building_number' || '|' || iban FROM public.tenants WHERE id = 'a2b10000-0000-4000-8000-000000000001'),
  '2468|SA0380000000608010167519', 'and they are saved');
SELECT throws_ok($$ UPDATE public.tenants SET iban = 'SA12' WHERE id = 'a2b10000-0000-4000-8000-000000000001' $$,
  '23514', NULL, 'an IBAN that is not SA and 22 digits is refused');

-- 19-21: a tailoring order paid at once for the business customer: the automatic
-- issue stops (the address is missing) and says why; the later issue does too.
SELECT public.create_tailoring_order('92b10000-0000-4000-8000-000000000011'::uuid,
  '{"customer_id":"e2b10000-0000-4000-8000-000000000001","paid_amount":100,"payment_method":"cash"}'::jsonb,
  '[{"garment_type":"thobe","fabric":"custom","fabric_id":"","quantity":1,"price":100}]'::jsonb);
CREATE TEMP TABLE t_order ON COMMIT DROP AS
  SELECT id FROM public.orders WHERE tenant_id = 'a2b10000-0000-4000-8000-000000000001' AND customer_id = 'e2b10000-0000-4000-8000-000000000001' AND kind = 'tailoring';
SELECT is((SELECT count(*)::int FROM public.tax_invoices WHERE order_id = (SELECT id FROM t_order)), 0,
  'the automatic issue issues no business invoice without the buyer''s address');
SELECT ok(EXISTS (SELECT 1 FROM public.order_history WHERE order_id = (SELECT id FROM t_order) AND notes LIKE '%أكمل بيانات المنشأة%'),
  'and the order''s history says why');
SELECT throws_like(format($$ SELECT public.issue_tax_invoice_for_order('92b10000-0000-4000-8000-000000000012'::uuid, %L::uuid) $$, (SELECT id FROM t_order)),
  '%أكمل بيانات المنشأة%', 'a later issue is refused the same way');

-- 22-23: the address completed on the customer, the later issue works and keeps it.
UPDATE public.customers SET cr_number = '1010101010',
  national_address = '{"building_number":"3311","street":"العليا","district":"الورود","city":"الرياض","postal_code":"12252"}'::jsonb
 WHERE id = 'e2b10000-0000-4000-8000-000000000001';
SELECT lives_ok(format($$ SELECT public.issue_tax_invoice_for_order('92b10000-0000-4000-8000-000000000013'::uuid, %L::uuid) $$, (SELECT id FROM t_order)),
  'with the address completed, the later issue works');
SELECT is((SELECT public.app_invoice_notes_meta(notes)->>'b2b_company_name' || '|' || (public.app_invoice_notes_meta(notes)->'b2b_address'->>'district')
                  || '|' || (public.app_invoice_notes_meta(notes)->>'b2b_cr') || '|' || jsonb_array_length(public.app_invoice_notes_meta(notes)->'items')
             FROM public.tax_invoices WHERE order_id = (SELECT id FROM t_order)),
  'مؤسسة سلطان السهلي|الورود|1010101010|1', 'its invoice keeps the company, the address and the CR, and still its lines');

-- 24: Q5, a shop whose VAT number is 14 digits cannot issue a business invoice.
SET LOCAL request.jwt.claims = '{"sub":"d2b10000-0000-4000-8000-000000000002"}';
SELECT throws_like($$ SELECT pg_temp.b2b_sale('92b10000-0000-4000-8000-000000000021'::uuid, 'short_seller') $$,
  '%فاتورة المنشآت تحتاج رقمك الضريبي%', 'a shop with a 14-digit VAT number is told to fix it or issue a simplified invoice');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
