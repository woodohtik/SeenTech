-- seen-open-verticals-task.md, wave 2 (item 2): a sofa's components -- foam,
-- springs, wood -- leave stock with the order at «تنجيد» (the furniture stage
-- that consumes materials), once. The shared components engine
-- (garment_components, update_order_status_with_components) serves it as it is.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/furniture_components_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(3);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, inventory_strategy) VALUES
  ('a0000000-0000-4000-8000-0000000000c8', 'Foam Shop', 'foam-shop@example.invalid', '0500000c81', 'active', true, 'furniture', 'centralized');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0000000-0000-4000-8000-0000000000c8', 'a0000000-0000-4000-8000-0000000000c8', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c0000000-0000-4000-8000-0000000000c8', 'a0000000-0000-4000-8000-0000000000c8', 'd0000000-0000-4000-8000-0000000000c8', 'Owner', 'foam-own@example.invalid', 'owner', NULL, 'active', 'b0000000-0000-4000-8000-0000000000c8');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e0000000-0000-4000-8000-0000000000c8', 'a0000000-0000-4000-8000-0000000000c8', 'عميلة', '0500000c82');
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit) VALUES
  ('f0000000-0000-4000-8000-0000000000c8', 'a0000000-0000-4000-8000-0000000000c8', 'إسفنج عالي الكثافة', 'accessories', 'accessories', 'piece', 'piece', 1, 'FOAM-1', 1);
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  ('a0000000-0000-4000-8000-0000000000c8', 'b0000000-0000-4000-8000-0000000000c8', 'f0000000-0000-4000-8000-0000000000c8', 500);
INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, branch_id) VALUES
  ('90000000-0000-4000-8000-0000000000c8', 'a0000000-0000-4000-8000-0000000000c8', 'e0000000-0000-4000-8000-0000000000c8', 'عميلة', 1, now() + interval '9 days', 800, 0, 'measurements_taken', 'frame_building', 'tailoring', 'b0000000-0000-4000-8000-0000000000c8');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0000000-0000-4000-8000-0000000000c8"}';
SELECT lives_ok($$
  SELECT public.update_order_status_with_components(
    '90000000-0000-4000-8000-0000000000c8', 'cutting', 'upholstery', NULL,
    '[{"item_id":"f0000000-0000-4000-8000-0000000000c8","quantity":120}]'::jsonb,
    NULL, gen_random_uuid(), NULL)
$$, 'a sofa goes to upholstery with 120 units of foam');
RESET ROLE;
SELECT is((SELECT quantity FROM public.branch_inventory WHERE item_id = 'f0000000-0000-4000-8000-0000000000c8'), 380::numeric,
  'the foam leaves stock (500 -> 380)');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0000000-0000-4000-8000-0000000000c8"}';
SELECT public.update_order_status_with_components(
  '90000000-0000-4000-8000-0000000000c8', 'sewing', 'finishing', NULL,
  '[{"item_id":"f0000000-0000-4000-8000-0000000000c8","quantity":120}]'::jsonb,
  NULL, gen_random_uuid(), NULL);
RESET ROLE;
SELECT is((SELECT quantity FROM public.branch_inventory WHERE item_id = 'f0000000-0000-4000-8000-0000000000c8'), 380::numeric,
  'once: the next stage takes nothing more');

SELECT * FROM finish();
ROLLBACK;
