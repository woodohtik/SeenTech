-- seen-ready-made-vertical-task.md, question 5: a ready-made shop's «مبروك» is its first product (then its
-- first sale, as any shop's), not its first fabric. claim_milestone('first_product'): true once the shop has a
-- product that is not a service, the first time only.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/ready_made_milestones_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(6);

SET session_replication_role = replica;
INSERT INTO public.users (id, email, display_name, phone) VALUES
  ('d0320000-0000-4000-8000-000000000001', 'rmm-a@example.invalid', 'مالك', '');
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, plan_id, inventory_strategy) VALUES
  ('a0320000-0000-4000-8000-000000000001', 'محل عبايات', 'rmm-a@example.invalid', 'd0320000-0000-4000-8000-000000000001', '', 'active', true, 'ready_made', 'free', 'centralized');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0320000-0000-4000-8000-000000000001', 'a0320000-0000-4000-8000-000000000001', 'Main', '', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('c0320000-0000-4000-8000-000000000001', 'a0320000-0000-4000-8000-000000000001', 'd0320000-0000-4000-8000-000000000001', 'مالك', 'rmm-a@example.invalid', 'owner', 'active', 'b0320000-0000-4000-8000-000000000001');
-- A service first: «تقصير» is not a product.
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit, is_service) VALUES
  ('f0320000-0000-4000-8000-000000000001', 'a0320000-0000-4000-8000-000000000001', 'تقصير', 'other', 'other', 'piece', 'piece', 1, 'RMM-1', 15, true);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0320000-0000-4000-8000-000000000001","email":"rmm-a@example.invalid"}';
SELECT is(public.claim_milestone('first_product'), false, 'a service only: no product to celebrate yet');
RESET ROLE;
SET session_replication_role = replica;
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit) VALUES
  ('f0320000-0000-4000-8000-000000000002', 'a0320000-0000-4000-8000-000000000001', 'عباية سوداء', 'ready_made', 'abayas', 'piece', 'piece', 1, 'RMM-2', 250);
SET session_replication_role = DEFAULT;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0320000-0000-4000-8000-000000000001","email":"rmm-a@example.invalid"}';
SELECT is(public.claim_milestone('first_product'), true, 'the first abaya: «مبروك»');
SELECT is(public.claim_milestone('first_product'), false, 'once only');
SELECT is(public.claim_milestone('first_fabric'), false, 'an abaya is not a fabric');
SELECT throws_ok($$ SELECT public.claim_milestone('no_such_key') $$, '22023', NULL, 'an unknown milestone is still refused');
RESET ROLE;
SELECT is((SELECT array_agg(key) FROM public.tenant_milestones WHERE tenant_id = 'a0320000-0000-4000-8000-000000000001'), ARRAY['first_product'],
  'kept for the shop');

SELECT * FROM finish();
ROLLBACK;
