-- seen-open-verticals-task.md, wave 1 (fabric stores item 2, question 5's
-- default): a fabric store may track each roll. A purchase order makes a roll
-- per unit received; a sale takes its metres from the scanned roll, else the
-- oldest. The metre balance stays the stock: rolls follow it and never block
-- a sale. A cloth that does not track rolls is untouched.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/stock_rolls_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(9);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a7700000-0000-4000-8000-000000000001', 'Roll Shop', 'roll-shop@example.invalid', '0500007701', 'active', true, 'fabric_store'),
  ('a7700000-0000-4000-8000-000000000002', 'Other Shop', 'roll-other@example.invalid', '0500007702', 'active', true, 'fabric_store');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b7700000-0000-4000-8000-000000000001', 'a7700000-0000-4000-8000-000000000001', 'Main', 'x', true),
  ('b7700000-0000-4000-8000-000000000002', 'a7700000-0000-4000-8000-000000000002', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c7700000-0000-4000-8000-000000000001', 'a7700000-0000-4000-8000-000000000001', 'd7700000-0000-4000-8000-000000000001', 'Owner', 'roll-own@example.invalid', 'owner', NULL, 'active', 'b7700000-0000-4000-8000-000000000001'),
  ('c7700000-0000-4000-8000-000000000002', 'a7700000-0000-4000-8000-000000000002', 'd7700000-0000-4000-8000-000000000002', 'Other', 'roll-oth@example.invalid', 'owner', NULL, 'active', 'b7700000-0000-4000-8000-000000000002');
INSERT INTO public.suppliers (id, tenant_id, name) VALUES
  ('e7700000-0000-4000-8000-000000000001', 'a7700000-0000-4000-8000-000000000001', 'مورّد');
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('57700000-0000-4000-8000-000000000001', 'a7700000-0000-4000-8000-000000000001', 'b7700000-0000-4000-8000-000000000001', 'c7700000-0000-4000-8000-000000000001', 'Owner', 0, 'open', now());
INSERT INTO public.inventory_items (id, tenant_id, name, category, unit, base_unit, conversion_rate, sku, price_per_unit, track_rolls) VALUES
  ('f7700000-0000-4000-8000-000000000001', 'a7700000-0000-4000-8000-000000000001', 'كتان', 'fabric', 'meter', 'meter', 1, 'ROLL-1', 20, true),
  ('f7700000-0000-4000-8000-000000000002', 'a7700000-0000-4000-8000-000000000001', 'حرير', 'fabric', 'meter', 'meter', 1, 'ROLL-2', 30, false);
SET session_replication_role = DEFAULT;

CREATE TEMP TABLE _r (v jsonb);
GRANT ALL ON _r TO authenticated;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000001"}';
-- Two rolls of 50 m of linen; 30 m of silk (not tracked).
SELECT public.create_purchase_order('87700000-0000-4000-8000-000000000001',
  '{"supplier_id":"e7700000-0000-4000-8000-000000000001","po_number":"PO-R"}'::jsonb,
  '[{"item_id":"f7700000-0000-4000-8000-000000000001","name":"كتان","quantity":2,"unit":"roll","conversion_rate":50,"base_quantity":100,"price_per_unit":500,"total":1000},
    {"item_id":"f7700000-0000-4000-8000-000000000002","name":"حرير","quantity":1,"unit":"roll","conversion_rate":30,"base_quantity":30,"price_per_unit":600,"total":600}]'::jsonb);
SELECT public.confirm_purchase_order('87700000-0000-4000-8000-000000000001');
RESET ROLE;

SELECT is((SELECT count(*) || ':' || trim_scale(sum(original_meters)) FROM public.stock_rolls WHERE item_id = 'f7700000-0000-4000-8000-000000000001'),
  '2:100', 'the order made a roll per unit: two rolls of 50 m');
SELECT is((SELECT count(*) FROM public.stock_rolls WHERE item_id = 'f7700000-0000-4000-8000-000000000002'), 0::bigint,
  'a cloth that does not track rolls gets none');
SELECT ok((SELECT bool_and(barcode ~ '^2[0-9]{12}$') FROM public.stock_rolls WHERE tenant_id = 'a7700000-0000-4000-8000-000000000001'),
  'each roll has its own internal barcode (EAN-13 from 2)');

-- The second roll's barcode, scanned at the sale: 3 m off that roll.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000001"}';
INSERT INTO _r SELECT public.create_pos_sale('97700000-0000-4000-8000-000000000001'::uuid,
  jsonb_build_object('shift_id', '57700000-0000-4000-8000-000000000001', 'customer_name', 'عميل', 'status', 'delivered', 'payment_method', 'cash', 'delivery_date', now()::text),
  jsonb_build_array(jsonb_build_object('type', 'ready_made', 'item_id', 'f7700000-0000-4000-8000-000000000001', 'name', 'كتان', 'quantity', 3, 'price', 20,
    'roll_id', (SELECT id FROM public.stock_rolls WHERE item_id = 'f7700000-0000-4000-8000-000000000001' ORDER BY received_at DESC, id DESC LIMIT 1))),
  '{}'::jsonb);
RESET ROLE;
SELECT is((SELECT string_agg(trim_scale(remaining_meters)::text, ',' ORDER BY received_at, id) FROM public.stock_rolls WHERE item_id = 'f7700000-0000-4000-8000-000000000001'),
  '50,47', 'the scanned roll gave its 3 m');

-- 60 m with no roll scanned: the oldest first, then the next.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000001"}';
INSERT INTO _r SELECT public.create_pos_sale('97700000-0000-4000-8000-000000000002'::uuid,
  jsonb_build_object('shift_id', '57700000-0000-4000-8000-000000000001', 'customer_name', 'عميل', 'status', 'delivered', 'payment_method', 'cash', 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"f7700000-0000-4000-8000-000000000001","name":"كتان","quantity":60,"price":20}]'::jsonb, '{}'::jsonb);
RESET ROLE;
SELECT is((SELECT string_agg(trim_scale(remaining_meters)::text, ',' ORDER BY received_at, id) FROM public.stock_rolls WHERE item_id = 'f7700000-0000-4000-8000-000000000001'),
  '0,37', 'the oldest roll is used up first, then the next');
SELECT is((SELECT quantity FROM public.branch_inventory WHERE item_id = 'f7700000-0000-4000-8000-000000000001' AND variant_id IS NULL), 37::numeric,
  'the balance moved as before (100 - 3 - 60)');

-- Rolls are the shop's own; the owner records a roll already in stock.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000002"}';
SELECT is((SELECT count(*) FROM public.stock_rolls), 0::bigint, 'another shop sees none of them');
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.add_stock_roll('f7700000-0000-4000-8000-000000000001', NULL, 25)
$$, 'the owner records a roll already in stock');
RESET ROLE;
SELECT is((SELECT quantity FROM public.branch_inventory WHERE item_id = 'f7700000-0000-4000-8000-000000000001' AND variant_id IS NULL), 37::numeric,
  'recording it does not change the balance');

SELECT * FROM finish();
ROLLBACK;
