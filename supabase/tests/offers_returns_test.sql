-- seen-promotional-offers-task.md, phase 5: a return refunds what the piece
-- really cost after the offer (its line's net and VAT), and all the returns
-- of a sale never refund more than was paid. A sale with no offer refunds
-- exactly what it did before.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/offers_returns_test.sql
BEGIN;
SELECT plan(6);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, vat_number, is_tax_enabled, default_tax_rate) VALUES
  ('ad400000-0000-4000-8000-000000000001', 'Offers Return Shop', 'or-shop@example.invalid', '0500016001', 'active', true, 'fabric_store', '300000000000003', true, 15);
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bd400000-0000-4000-8000-000000000001', 'ad400000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cd400000-0000-4000-8000-000000000001', 'ad400000-0000-4000-8000-000000000001', 'dd400000-0000-4000-8000-000000000001', 'Owner', 'or-own@example.invalid', 'owner', NULL, 'active', 'bd400000-0000-4000-8000-000000000001');
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('5d400000-0000-4000-8000-000000000001', 'ad400000-0000-4000-8000-000000000001', 'bd400000-0000-4000-8000-000000000001', 'cd400000-0000-4000-8000-000000000001', 'Owner', 1000, 'open', now() - interval '1 hour');
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, tax_type) VALUES
  ('fd400000-0000-4000-8000-000000000001', 'ad400000-0000-4000-8000-000000000001', 'ثوب جاهز فاخر', 'ready_made', 'ready', 'piece', 'piece', 1, 'OR-1', 200, 'inclusive'),
  ('fd400000-0000-4000-8000-000000000002', 'ad400000-0000-4000-8000-000000000001', 'ثوب جاهز', 'ready_made', 'ready', 'piece', 'piece', 1, 'OR-2', 150, 'inclusive');
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  ('ad400000-0000-4000-8000-000000000001', 'bd400000-0000-4000-8000-000000000001', 'fd400000-0000-4000-8000-000000000001', 20),
  ('ad400000-0000-4000-8000-000000000001', 'bd400000-0000-4000-8000-000000000001', 'fd400000-0000-4000-8000-000000000002', 20);
INSERT INTO public.offers (id, tenant_id, name_ar, kind, rule, starts_on) VALUES
  ('0d400000-0000-4000-8000-000000000001', 'ad400000-0000-4000-8000-000000000001', 'اشترِ قطعتين والثالثة مجاناً', 'buy_x_get_y',
   '{"scope":{"kind":"products"},"buyQty":2,"getQty":1,"getPercent":100}', current_date - 1);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd400000-0000-4000-8000-000000000001"}';
-- With the offer: 200 + 150 x 2 = 350 paid.
SELECT public.create_pos_sale('9d400000-0000-4000-8000-000000000001'::uuid,
  jsonb_build_object('shift_id', '5d400000-0000-4000-8000-000000000001', 'customer_name', 'عميل', 'status', 'delivered', 'payment_method', 'cash', 'paid_amount', 350, 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"fd400000-0000-4000-8000-000000000001","name":"ثوب جاهز فاخر","quantity":1,"price":1},
    {"type":"ready_made","item_id":"fd400000-0000-4000-8000-000000000002","name":"ثوب جاهز","quantity":2,"price":1}]'::jsonb, '{}'::jsonb);
-- Without an offer (removed), with a manual 10% off: 200 + 150 = 350 -> 315.
SELECT public.create_pos_sale('9d400000-0000-4000-8000-000000000002'::uuid,
  jsonb_build_object('shift_id', '5d400000-0000-4000-8000-000000000001', 'customer_name', 'عميل', 'status', 'delivered', 'payment_method', 'cash', 'paid_amount', 315, 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"fd400000-0000-4000-8000-000000000001","name":"ثوب جاهز فاخر","quantity":1,"price":1},
    {"type":"ready_made","item_id":"fd400000-0000-4000-8000-000000000002","name":"ثوب جاهز","quantity":1,"price":1}]'::jsonb,
  '{"discount_type":"percent","discount_value":10,"excluded_offers":["0d400000-0000-4000-8000-000000000001"]}'::jsonb);
RESET ROLE;

SELECT is((SELECT total_amount FROM public.orders WHERE id = '9d400000-0000-4000-8000-000000000001'), 350::numeric, 'the sale with the offer: 350');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd400000-0000-4000-8000-000000000001"}';
SELECT is((public.process_sales_return('9d400011-0000-4000-8000-000000000011'::uuid, '9d400000-0000-4000-8000-000000000001'::uuid,
  '5d400000-0000-4000-8000-000000000001'::uuid,
  jsonb_build_array(jsonb_build_object('order_item_id', (SELECT id FROM public.order_items WHERE order_id = '9d400000-0000-4000-8000-000000000001' AND item_id = 'fd400000-0000-4000-8000-000000000001'), 'quantity', 1)),
  'مقاس', 'cash')->>'refunded_amount')::numeric, 140::numeric, 'returning the 200 thobe refunds 140, what it cost after the offer');
SELECT is((public.process_sales_return('9d400012-0000-4000-8000-000000000012'::uuid, '9d400000-0000-4000-8000-000000000001'::uuid,
  '5d400000-0000-4000-8000-000000000001'::uuid,
  jsonb_build_array(jsonb_build_object('order_item_id', (SELECT id FROM public.order_items WHERE order_id = '9d400000-0000-4000-8000-000000000001' AND item_id = 'fd400000-0000-4000-8000-000000000002'), 'quantity', 1)),
  'مقاس', 'cash')->>'refunded_amount')::numeric, 105::numeric, 'one of the two 150 thobes: 105');
SELECT is((public.process_sales_return('9d400013-0000-4000-8000-000000000013'::uuid, '9d400000-0000-4000-8000-000000000001'::uuid,
  '5d400000-0000-4000-8000-000000000001'::uuid,
  jsonb_build_array(jsonb_build_object('order_item_id', (SELECT id FROM public.order_items WHERE order_id = '9d400000-0000-4000-8000-000000000001' AND item_id = 'fd400000-0000-4000-8000-000000000002'), 'quantity', 1)),
  'مقاس', 'cash')->>'refunded_amount')::numeric, 105::numeric, 'and the other: 105');
RESET ROLE;
SELECT is((SELECT sum(refunded_amount) FROM public.sales_returns WHERE order_id = '9d400000-0000-4000-8000-000000000001'), 350::numeric,
  'all the returns together: exactly the 350 paid, never more');

-- The sale with no offer: the old formula (the order's one discount ratio), to the halala.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd400000-0000-4000-8000-000000000001"}';
SELECT is((public.process_sales_return('9d400021-0000-4000-8000-000000000021'::uuid, '9d400000-0000-4000-8000-000000000002'::uuid,
  '5d400000-0000-4000-8000-000000000001'::uuid,
  jsonb_build_array(jsonb_build_object('order_item_id', (SELECT id FROM public.order_items WHERE order_id = '9d400000-0000-4000-8000-000000000002' AND item_id = 'fd400000-0000-4000-8000-000000000001'), 'quantity', 1)),
  'مقاس', 'cash')->>'refunded_amount')::numeric,
  (SELECT e + round(e * r, 2) FROM (
     SELECT round(200 * ((o.total_amount / (1 + o.tax_rate)) / ((o.total_amount / (1 + o.tax_rate)) + o.discount_amount)), 2) AS e, o.tax_rate AS r
       FROM public.orders o WHERE o.id = '9d400000-0000-4000-8000-000000000002') x),
  'a sale with no offer refunds what it did before (the order''s discount ratio)');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
