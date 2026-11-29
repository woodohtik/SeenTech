-- seen-open-verticals-task.md, phase 5: a starter kit per vertical -- sample
-- fabrics and materials, services, each piece's default components -- added
-- to a shop on request (optional at sign-up, or from settings), at zero
-- stock, never twice. Men's tailoring has none.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/vertical_starter_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(8);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a0300000-0000-4000-8000-000000000001', 'Sofa Shop', 'st-sofa@example.invalid', '0500017001', 'active', true, 'furniture'),
  ('a0300000-0000-4000-8000-000000000002', 'Thobe Shop', 'st-thobe@example.invalid', '0500017002', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0300000-0000-4000-8000-000000000001', 'a0300000-0000-4000-8000-000000000001', 'Main', 'x', true),
  ('b0300000-0000-4000-8000-000000000002', 'a0300000-0000-4000-8000-000000000002', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c0300000-0000-4000-8000-000000000001', 'a0300000-0000-4000-8000-000000000001', 'd0300000-0000-4000-8000-000000000001', 'Owner', 'st-own1@example.invalid', 'owner', NULL, 'active', 'b0300000-0000-4000-8000-000000000001'),
  ('c0300000-0000-4000-8000-000000000002', 'a0300000-0000-4000-8000-000000000002', 'd0300000-0000-4000-8000-000000000002', 'Owner', 'st-own2@example.invalid', 'owner', NULL, 'active', 'b0300000-0000-4000-8000-000000000002'),
  ('c0300000-0000-4000-8000-000000000003', 'a0300000-0000-4000-8000-000000000001', 'd0300000-0000-4000-8000-000000000003', 'Tailor', 'st-tai@example.invalid', 'tailor', NULL, 'active', 'b0300000-0000-4000-8000-000000000001');
-- The shop already has its own velvet: the kit's is not added again.
INSERT INTO public.inventory_items (id, tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, price_per_unit) VALUES
  ('f0300000-0000-4000-8000-000000000001', 'a0300000-0000-4000-8000-000000000001', 'مخمل', 'fabric', 'upholstery_fabric', 'meter', 'meter', 1, 'OWN-1', 70);
SET session_replication_role = DEFAULT;

SELECT ok((SELECT count(*) FROM public.vertical_starter_items WHERE vertical_key = 'furniture') >= 8, 'furniture has a kit');
SELECT is((SELECT count(*) FROM public.vertical_starter_items WHERE vertical_key = 'mens_tailoring'), 0::bigint, 'men''s tailoring has none');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0300000-0000-4000-8000-000000000003"}';
SELECT throws_ok($$ SELECT public.apply_vertical_starter() $$, '42501', NULL, 'a tailor cannot add it');
SET LOCAL request.jwt.claims = '{"sub":"d0300000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$ SELECT public.apply_vertical_starter() $$, 'the owner adds the kit');
SELECT is((SELECT count(*) FROM public.inventory_items WHERE name = 'مخمل'), 1::bigint, 'the shop''s own velvet stays the only one (its price 70)');
SELECT ok(EXISTS (SELECT 1 FROM public.inventory_items WHERE name = 'توصيل وتركيب' AND is_service)
      AND EXISTS (SELECT 1 FROM public.garment_components gc JOIN public.inventory_items i ON i.id = gc.item_id WHERE gc.garment_type = 'كنب' AND i.name LIKE 'إسفنج%'),
  'with its services and a sofa''s default foam');
SELECT is((SELECT coalesce(sum(quantity), 0) FROM public.branch_inventory), 0::numeric, 'at zero stock');
SELECT public.apply_vertical_starter();
SELECT is((SELECT count(*) FROM public.inventory_items) - (SELECT count(*) FROM public.vertical_starter_items WHERE vertical_key = 'furniture'), 0::bigint,
  'twice adds nothing more (the kit plus nothing: its velvet was the shop''s)');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
