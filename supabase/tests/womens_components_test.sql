-- seen-open-verticals-task.md, wave 1 (women's tailoring item 5, shared item
-- 4): the components of a dress -- beads, crystals, lace -- leave stock with
-- the order at its cutting stage, once, like the thobe's buttons. The thobe's
-- design (garment_components, update_order_status_with_components) already
-- keys on the stored stage, so a women's shop uses it as it is; this holds it.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/womens_components_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(3);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, inventory_strategy) VALUES
  ('a0000000-0000-4000-8000-0000000000c7', 'Beads Shop', 'bead-shop@example.invalid', '0500000c71', 'active', true, 'womens_tailoring', 'centralized');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0000000-0000-4000-8000-0000000000c7', 'a0000000-0000-4000-8000-0000000000c7', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c0000000-0000-4000-8000-0000000000c7', 'a0000000-0000-4000-8000-0000000000c7', 'd0000000-0000-4000-8000-0000000000c7', 'Owner', 'bead-own@example.invalid', 'owner', NULL, 'active', 'b0000000-0000-4000-8000-0000000000c7');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e0000000-0000-4000-8000-0000000000c7', 'a0000000-0000-4000-8000-0000000000c7', 'عميلة', '0500000c72');
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit) VALUES
  ('f0000000-0000-4000-8000-0000000000c7', 'a0000000-0000-4000-8000-0000000000c7', 'خرز كريستال', 'accessories', 'accessories', 'piece', 'piece', 1, 'BEAD-1', 1);
INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
  ('a0000000-0000-4000-8000-0000000000c7', 'b0000000-0000-4000-8000-0000000000c7', 'f0000000-0000-4000-8000-0000000000c7', 500);
INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, branch_id) VALUES
  ('90000000-0000-4000-8000-0000000000c7', 'a0000000-0000-4000-8000-0000000000c7', 'e0000000-0000-4000-8000-0000000000c7', 'عميلة', 1, now() + interval '9 days', 800, 0, 'measurements_taken', 'measurements_taken', 'tailoring', 'b0000000-0000-4000-8000-0000000000c7');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0000000-0000-4000-8000-0000000000c7"}';
SELECT lives_ok($$
  SELECT public.update_order_status_with_components(
    '90000000-0000-4000-8000-0000000000c7', 'cutting', 'cutting', NULL,
    '[{"item_id":"f0000000-0000-4000-8000-0000000000c7","quantity":120}]'::jsonb,
    NULL, gen_random_uuid(), NULL)
$$, 'a dress goes to cutting with 120 crystal beads');
RESET ROLE;
SELECT is((SELECT quantity FROM public.branch_inventory WHERE item_id = 'f0000000-0000-4000-8000-0000000000c7'), 380::numeric,
  'the beads leave stock (500 -> 380)');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0000000-0000-4000-8000-0000000000c7"}';
SELECT public.update_order_status_with_components(
  '90000000-0000-4000-8000-0000000000c7', 'sewing', 'sewing', NULL,
  '[{"item_id":"f0000000-0000-4000-8000-0000000000c7","quantity":120}]'::jsonb,
  NULL, gen_random_uuid(), NULL);
RESET ROLE;
SELECT is((SELECT quantity FROM public.branch_inventory WHERE item_id = 'f0000000-0000-4000-8000-0000000000c7'), 380::numeric,
  'once: the next stage takes nothing more');

SELECT * FROM finish();
ROLLBACK;
