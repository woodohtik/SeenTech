-- seen-open-verticals-task.md, wave 1 (shared item 5): services with a price
-- -- an alteration, labour, installation, delivery -- are sold like any item
-- but have no stock: the sale takes nothing from stock and never conflicts.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/services_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(4);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a0000000-0000-4000-8000-0000000000f1', 'Service Shop', 'svc-shop@example.invalid', '0500000f11', 'active', true, 'womens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-0000000000f1', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c0000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-0000000000f1', 'd0000000-0000-4000-8000-0000000000f1', 'Owner', 'svc-own@example.invalid', 'owner', NULL, 'active', 'b0000000-0000-4000-8000-0000000000f1');
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('50000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-0000000000f1', 'b0000000-0000-4000-8000-0000000000f1', 'c0000000-0000-4000-8000-0000000000f1', 'Owner', 0, 'open', now());
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, is_service) VALUES
  ('f0000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-0000000000f1', 'تقصير عباية', 'other', 'other', 'piece', 'piece', 1, 'SVC-1', 25, true),
  ('f0000000-0000-4000-8000-0000000000f2', 'a0000000-0000-4000-8000-0000000000f1', 'عباية جاهزة', 'ready_made', 'ready_made', 'piece', 'piece', 1, 'SVC-2', 200, false);
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  ('a0000000-0000-4000-8000-0000000000f1', 'b0000000-0000-4000-8000-0000000000f1', 'f0000000-0000-4000-8000-0000000000f2', 3);
SET session_replication_role = DEFAULT;

CREATE TEMP TABLE _r (v jsonb);
GRANT ALL ON _r TO authenticated;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0000000-0000-4000-8000-0000000000f1"}';
INSERT INTO _r SELECT public.create_pos_sale('90000000-0000-4000-8000-0000000000f1'::uuid,
  jsonb_build_object('shift_id', '50000000-0000-4000-8000-0000000000f1', 'customer_name', 'عميلة', 'status', 'delivered', 'payment_method', 'cash', 'delivery_date', now()::text),
  '[{"type":"ready_made","item_id":"f0000000-0000-4000-8000-0000000000f1","name":"تقصير عباية","quantity":2,"price":1},
    {"type":"ready_made","item_id":"f0000000-0000-4000-8000-0000000000f2","name":"عباية جاهزة","quantity":1,"price":1}]'::jsonb, '{}'::jsonb);
RESET ROLE;

SELECT is((SELECT (v->>'stock_conflicts')::int FROM _r), 0, 'a service with no stock is not a stock conflict');
SELECT is((SELECT count(*) FROM public.branch_inventory WHERE item_id = 'f0000000-0000-4000-8000-0000000000f1'), 0::bigint,
  'and takes nothing from stock (no stock row at all)');
SELECT is((SELECT price FROM public.order_items WHERE order_id = '90000000-0000-4000-8000-0000000000f1' AND item_id = 'f0000000-0000-4000-8000-0000000000f1'), 25::numeric,
  'it is sold at its price');
SELECT is((SELECT quantity FROM public.branch_inventory WHERE item_id = 'f0000000-0000-4000-8000-0000000000f2'), 2::numeric,
  'the product on the same sale leaves stock as before (3 -> 2)');

SELECT * FROM finish();
ROLLBACK;
