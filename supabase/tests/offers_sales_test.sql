-- seen-promotional-offers-task.md, phase 4: the sale and the order apply the
-- shop's offers on the server -- the task's own figures, the manual discount
-- after the offer, «بدون عرض», a wholesale customer, an order from a quote,
-- an edit from the snapshot after the offer is deleted, and the POS.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/offers_sales_test.sql
BEGIN;
SELECT plan(21);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, vat_number, is_tax_enabled, default_tax_rate, tax_settings) VALUES
  ('ad300000-0000-4000-8000-000000000001', 'Offers Sale Shop', 'os-shop@example.invalid', '0500015001', 'active', true, 'mens_tailoring',
   '300000000000003', true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bd300000-0000-4000-8000-000000000001', 'ad300000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cd300000-0000-4000-8000-000000000001', 'ad300000-0000-4000-8000-000000000001', 'dd300000-0000-4000-8000-000000000001', 'Owner', 'os-own@example.invalid', 'owner', NULL, 'active', 'bd300000-0000-4000-8000-000000000001');
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('5d300000-0000-4000-8000-000000000001', 'ad300000-0000-4000-8000-000000000001', 'bd300000-0000-4000-8000-000000000001', 'cd300000-0000-4000-8000-000000000001', 'Owner', 0, 'open', now() - interval '1 hour');
INSERT INTO public.customers (id, tenant_id, name, phone, price_level) VALUES
  ('ed300000-0000-4000-8000-000000000001', 'ad300000-0000-4000-8000-000000000001', 'عميل', '0500015002', 'retail'),
  ('ed300000-0000-4000-8000-000000000002', 'ad300000-0000-4000-8000-000000000001', 'عميل جملة', '0500015003', 'wholesale');
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, tax_type) VALUES
  ('fd300000-0000-4000-8000-000000000001', 'ad300000-0000-4000-8000-000000000001', 'شماغ', 'accessories', 'accessories', 'piece', 'piece', 1, 'OS-1', 100, 'inclusive');
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  ('ad300000-0000-4000-8000-000000000001', 'bd300000-0000-4000-8000-000000000001', 'fd300000-0000-4000-8000-000000000001', 50);
INSERT INTO public.offers (id, tenant_id, name_ar, kind, rule, starts_on, sort) VALUES
  ('0d300000-0000-4000-8000-000000000001', 'ad300000-0000-4000-8000-000000000001', 'فصّل ثوبين والثالث مجاناً', 'buy_x_get_y',
   '{"scope":{"kind":"tailoring"},"buyQty":2,"getQty":1,"getPercent":100}', current_date - 1, 1),
  ('0d300000-0000-4000-8000-000000000002', 'ad300000-0000-4000-8000-000000000001', 'اشترِ قطعتين والثالثة مجاناً', 'buy_x_get_y',
   '{"scope":{"kind":"products"},"buyQty":2,"getQty":1,"getPercent":100}', current_date - 1, 2);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd300000-0000-4000-8000-000000000001"}';
-- 1) 3 thobes x 150 with VAT, with a forged offer figure from the browser.
SELECT public.create_tailoring_order('9d300000-0000-4000-8000-000000000001'::uuid,
  '{"customer_id":"ed300000-0000-4000-8000-000000000001","offer_discount_amount":999,"applied_offers":[{"amount":999}]}'::jsonb,
  '[{"garment_type":"ثوب","quantity":3,"price":150,"offerDiscount":449}]'::jsonb);
-- 2) 200 + 150 + 150.
SELECT public.create_tailoring_order('9d300000-0000-4000-8000-000000000002'::uuid, '{"customer_id":"ed300000-0000-4000-8000-000000000001"}'::jsonb,
  '[{"garment_type":"ثوب","quantity":1,"price":200},{"garment_type":"ثوب","quantity":1,"price":150},{"garment_type":"ثوب","quantity":1,"price":150}]'::jsonb);
-- 3) the offer, then a manual 20 off what is left.
SELECT public.create_tailoring_order('9d300000-0000-4000-8000-000000000003'::uuid, '{"customer_id":"ed300000-0000-4000-8000-000000000001","discount_amount":20}'::jsonb,
  '[{"garment_type":"ثوب","quantity":3,"price":150}]'::jsonb);
-- 4) «بدون عرض».
SELECT public.create_tailoring_order('9d300000-0000-4000-8000-000000000004'::uuid,
  '{"customer_id":"ed300000-0000-4000-8000-000000000001","excluded_offers":["0d300000-0000-4000-8000-000000000001"]}'::jsonb,
  '[{"garment_type":"ثوب","quantity":3,"price":150}]'::jsonb);
-- 5) a wholesale customer; 6) an order made from a quote.
SELECT public.create_tailoring_order('9d300000-0000-4000-8000-000000000005'::uuid, '{"customer_id":"ed300000-0000-4000-8000-000000000002"}'::jsonb,
  '[{"garment_type":"ثوب","quantity":3,"price":150}]'::jsonb);
SELECT public.create_tailoring_order('9d300000-0000-4000-8000-000000000006'::uuid, '{"customer_id":"ed300000-0000-4000-8000-000000000001","no_offers":true}'::jsonb,
  '[{"garment_type":"ثوب","quantity":3,"price":150}]'::jsonb);
RESET ROLE;

SELECT is((SELECT total_amount || '|' || tax_amount || '|' || offer_discount_amount || '|' || discount_amount FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000001'),
  '300.00|39.13|150.00|0.00', '3 x 150 with «the third free»: 300 (VAT 39.13), the offer 150, no manual discount -- the browser''s figures ignored');
SELECT is((SELECT applied_offers->0->>'name' || '|' || (applied_offers->0->>'amount') || '|' || (applied_offers->0->'rule'->>'buyQty') FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000001'),
  'فصّل ثوبين والثالث مجاناً|150.00|2', 'the order keeps the offer''s snapshot, its rule with it');
SELECT is((SELECT offer_discount || '|' || line_net || '|' || line_tax || '|' || offer_id FROM public.order_items WHERE order_id = '9d300000-0000-4000-8000-000000000001'),
  '150.00|260.87|39.13|0d300000-0000-4000-8000-000000000001', 'and the line its share, its net and VAT after it, and the offer');
SELECT is((SELECT array_agg(line_net + line_tax ORDER BY price DESC, offer_discount DESC) FROM public.order_items WHERE order_id = '9d300000-0000-4000-8000-000000000002'),
  ARRAY[140, 105, 105]::numeric[], '200 + 150 + 150: the lines become 140, 105 and 105');
SELECT is((SELECT total_amount FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000002'), 350::numeric, 'and the order 350');
SELECT is((SELECT total_amount || '|' || discount_amount || '|' || offer_discount_amount FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000003'),
  '280.00|20.00|150.00', 'a manual 20 comes off after the offer, and stays apart from it');
SELECT is((SELECT total_amount::text || '|' || COALESCE(applied_offers::text, 'none') FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000004'),
  '450.00|none', '«بدون عرض»: the full price');
SELECT ok((SELECT notes LIKE '%بدون عرض: فصّل ثوبين والثالث مجاناً%' FROM public.order_history WHERE order_id = '9d300000-0000-4000-8000-000000000004'),
  'and the order''s history says which offer was removed');
SELECT is((SELECT total_amount FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000005'), 450::numeric, 'a wholesale customer takes no offer');
SELECT is((SELECT total_amount FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000006'), 450::numeric, 'an order made from a quote takes no offer');

-- 7) the offer is deleted; editing order 1 to four thobes works it out from the snapshot.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd300000-0000-4000-8000-000000000001"}';
DELETE FROM public.offers WHERE id = '0d300000-0000-4000-8000-000000000001';
SELECT public.update_tailoring_order('9d300000-0000-4000-8000-000000000011'::uuid, '9d300000-0000-4000-8000-000000000001'::uuid, '{}'::jsonb,
  '[{"garment_type":"ثوب","quantity":4,"price":150}]'::jsonb, 'ثوب رابع');
SELECT public.create_tailoring_order('9d300000-0000-4000-8000-000000000007'::uuid, '{"customer_id":"ed300000-0000-4000-8000-000000000001"}'::jsonb,
  '[{"garment_type":"ثوب","quantity":3,"price":150}]'::jsonb);
-- 8) the POS: three shemaghs at 100 with VAT, the third free; then the same sale again.
SELECT public.create_pos_sale('9d300000-0000-4000-8000-000000000021'::uuid,
  jsonb_build_object('shift_id', '5d300000-0000-4000-8000-000000000001', 'customer_name', 'عميل نقدي', 'status', 'delivered', 'payment_method', 'cash',
                     'paid_amount', 200, 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"fd300000-0000-4000-8000-000000000001","name":"شماغ","quantity":3,"price":1}]'::jsonb, '{}'::jsonb);
RESET ROLE;

SELECT is((SELECT total_amount || '|' || offer_discount_amount FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000001'),
  '450.00|150.00', 'an edit to four thobes: one still free, from the snapshot, though the offer was deleted');
SELECT ok((SELECT applied_offers->0->'rule' IS NOT NULL FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000001'), 'and the snapshot stays');
SELECT is((SELECT total_amount FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000007'), 450::numeric, 'a new order after the deletion takes no offer');
SELECT is((SELECT total_amount || '|' || tax_amount || '|' || offer_discount_amount FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000021'),
  '200.00|26.09|86.96', 'the POS: 3 x 100 with VAT, the third free -- 200, VAT 26.09, the offer 86.96 before VAT (like its manual discount)');
SELECT is((SELECT total_amount FROM public.tax_invoices WHERE order_id = '9d300000-0000-4000-8000-000000000021'), 200::numeric, 'its tax invoice says 200');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd300000-0000-4000-8000-000000000001"}';
SELECT is((public.create_pos_sale('9d300000-0000-4000-8000-000000000021'::uuid,
  jsonb_build_object('shift_id', '5d300000-0000-4000-8000-000000000001', 'customer_name', 'عميل نقدي', 'status', 'delivered', 'payment_method', 'cash',
                     'paid_amount', 200, 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"fd300000-0000-4000-8000-000000000001","name":"شماغ","quantity":3,"price":1}]'::jsonb, '{}'::jsonb)->>'total_amount')::numeric,
  200::numeric, 'the same sale sent again gives the same figure');
SELECT is((SELECT count(*) FROM public.orders WHERE id = '9d300000-0000-4000-8000-000000000021'), 1::bigint, 'and no second sale');
SELECT is((SELECT uses || '|' || total FROM public.app_offer_usage() WHERE offer_id = '0d300000-0000-4000-8000-000000000002'), '1|100.00',
  'the settings screen''s count: the POS offer used once, 100 off');
-- Phase 8: what the ZATCA XML sends (zatca_stamp_document: each line's
-- line_net and line_tax) adds up to the header for every order with an offer.
SELECT is((SELECT count(*) FROM public.orders o
  WHERE o.tenant_id = 'ad300000-0000-4000-8000-000000000001' AND o.offer_discount_amount > 0
    AND ((SELECT sum(line_net) FROM public.order_items WHERE order_id = o.id) <> o.total_amount - o.tax_amount
      OR (SELECT sum(line_tax) FROM public.order_items WHERE order_id = o.id) <> o.tax_amount)), 0::bigint,
  'ZATCA: the lines'' net and VAT add up to the header on every order with an offer');

-- Phase 8: the shift's close keeps the offers' discounts apart from the manual
-- discount, and the gross sales include them.
SELECT is((SELECT (public.close_shift('9d300000-0000-4000-8000-0000000000c1'::uuid, '5d300000-0000-4000-8000-000000000001'::uuid, 0)->'totals'->>'offerDiscounts')::numeric
  = (SELECT sum(offer_discount_amount) FROM public.orders WHERE shift_id = '5d300000-0000-4000-8000-000000000001' AND status <> 'cancelled')), true,
  'the Z report: «خصومات العروض» is the shift''s orders'' offer discounts');
RESET ROLE;
SELECT is((SELECT ((totals->>'grossSales')::numeric = (totals->>'totalSales')::numeric + (totals->>'discounts')::numeric + (totals->>'offerDiscounts')::numeric)
  FROM public.shifts WHERE id = '5d300000-0000-4000-8000-000000000001'), true, 'and gross sales = sales + manual discounts + offer discounts');

SELECT * FROM finish();
ROLLBACK;
