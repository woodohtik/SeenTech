-- seen-promotional-offers-task.md, acceptance: an offline sale is worked out
-- at the moment it was made -- an offer that ended yesterday still applies to
-- a sale made yesterday and synced today, and not to a sale made today.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/offers_offline_test.sql
BEGIN;
SELECT plan(3);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, vat_number, is_tax_enabled, default_tax_rate, tax_settings) VALUES
  ('ad310000-0000-4000-8000-000000000001', 'Offers Offline Shop', 'oo-shop@example.invalid', '0500015101', 'active', true, 'mens_tailoring',
   '300000000000003', true, 15, '{"enabled":true,"tailoringTaxType":"inclusive","vatRate":15}');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bd310000-0000-4000-8000-000000000001', 'ad310000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cd310000-0000-4000-8000-000000000001', 'ad310000-0000-4000-8000-000000000001', 'dd310000-0000-4000-8000-000000000001', 'Owner', 'oo-own@example.invalid', 'owner', NULL, 'active', 'bd310000-0000-4000-8000-000000000001');
-- The shift opened two days ago and is still open (a till offline overnight).
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('5d310000-0000-4000-8000-000000000001', 'ad310000-0000-4000-8000-000000000001', 'bd310000-0000-4000-8000-000000000001', 'cd310000-0000-4000-8000-000000000001', 'Owner', 0, 'open', now() - interval '2 days');
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, tax_type) VALUES
  ('fd310000-0000-4000-8000-000000000001', 'ad310000-0000-4000-8000-000000000001', 'شماغ', 'accessories', 'accessories', 'piece', 'piece', 1, 'OO-1', 100, 'inclusive');
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  ('ad310000-0000-4000-8000-000000000001', 'bd310000-0000-4000-8000-000000000001', 'fd310000-0000-4000-8000-000000000001', 50);
-- The offer's last day was yesterday (the shop's day, Riyadh).
INSERT INTO public.offers (id, tenant_id, name_ar, kind, rule, starts_on, ends_on, sort) VALUES
  ('0d310000-0000-4000-8000-000000000001', 'ad310000-0000-4000-8000-000000000001', 'اشترِ قطعتين والثالثة مجاناً', 'buy_x_get_y',
   '{"scope":{"kind":"products"},"buyQty":2,"getQty":1,"getPercent":100}',
   (now() AT TIME ZONE 'Asia/Riyadh')::date - 5, (now() AT TIME ZONE 'Asia/Riyadh')::date - 1, 1);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd310000-0000-4000-8000-000000000001"}';
-- 1) made yesterday offline, synced now; 2) the same cart made now.
SELECT public.create_pos_sale('9d310000-0000-4000-8000-000000000001'::uuid,
  jsonb_build_object('shift_id', '5d310000-0000-4000-8000-000000000001', 'customer_name', 'عميل نقدي', 'status', 'delivered', 'payment_method', 'cash',
                     'paid_amount', 200, 'delivery_date', now()::text, 'sold_at', (now() - interval '1 day')::text),
  '[{"type":"ready_made","item_id":"fd310000-0000-4000-8000-000000000001","name":"شماغ","quantity":3,"price":1}]'::jsonb, '{}'::jsonb);
SELECT public.create_pos_sale('9a310000-0000-4000-8000-000000000002'::uuid,
  jsonb_build_object('shift_id', '5d310000-0000-4000-8000-000000000001', 'customer_name', 'عميل نقدي', 'status', 'delivered', 'payment_method', 'cash',
                     'paid_amount', 300, 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"fd310000-0000-4000-8000-000000000001","name":"شماغ","quantity":3,"price":1}]'::jsonb, '{}'::jsonb);
RESET ROLE;

SELECT is((SELECT total_amount || '|' || offer_discount_amount FROM public.orders WHERE id = '9d310000-0000-4000-8000-000000000001'),
  '200.00|86.96', 'a sale made yesterday offline takes the offer that was running yesterday');
SELECT is((SELECT applied_offers->0->>'id' FROM public.orders WHERE id = '9d310000-0000-4000-8000-000000000001'),
  '0d310000-0000-4000-8000-000000000001', 'and keeps its snapshot');
SELECT is((SELECT ARRAY[total_amount, offer_discount_amount] FROM public.orders WHERE id = '9a310000-0000-4000-8000-000000000002'),
  ARRAY[300, 0]::numeric[], 'the same cart sold today: the offer has ended, nothing off');

SELECT * FROM finish();
ROLLBACK;
