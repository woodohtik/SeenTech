-- seen-open-verticals-task.md, wave 1 (women's tailoring item 2): a shop's
-- default fabric per garment («عباية» = 3.5 m), which the order form fills in
-- and the staff member can change on the order.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/garment_fabric_defaults_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(5);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a0000000-0000-4000-8000-0000000000d1', 'Abaya Shop', 'gfd-a@example.invalid', '0500000d11', 'active', true, 'womens_tailoring'),
  ('a0000000-0000-4000-8000-0000000000d2', 'Other Shop', 'gfd-b@example.invalid', '0500000d21', 'active', true, 'womens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'Main', 'x', true),
  ('b0000000-0000-4000-8000-0000000000d2', 'a0000000-0000-4000-8000-0000000000d2', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c0000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'd0000000-0000-4000-8000-0000000000d1', 'Owner A', 'gfd-oa@example.invalid', 'owner', NULL, 'active', 'b0000000-0000-4000-8000-0000000000d1'),
  ('c0000000-0000-4000-8000-0000000000d2', 'a0000000-0000-4000-8000-0000000000d2', 'd0000000-0000-4000-8000-0000000000d2', 'Owner B', 'gfd-ob@example.invalid', 'owner', NULL, 'active', 'b0000000-0000-4000-8000-0000000000d2');
INSERT INTO public.garment_fabric_defaults (tenant_id, garment_type, meters) VALUES
  ('a0000000-0000-4000-8000-0000000000d2', 'عباية', 4);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0000000-0000-4000-8000-0000000000d1"}';
SELECT lives_ok($$
  INSERT INTO public.garment_fabric_defaults (tenant_id, garment_type, meters)
  VALUES ('a0000000-0000-4000-8000-0000000000d1', 'عباية', 3.5)
$$, 'the owner sets an abaya at 3.5 m');
SELECT is((SELECT meters FROM public.garment_fabric_defaults WHERE garment_type = 'عباية'), 3.5::numeric,
  'and reads only the own shop''s figure (not the other shop''s 4 m)');
SELECT throws_ok($$
  INSERT INTO public.garment_fabric_defaults (tenant_id, garment_type, meters)
  VALUES ('a0000000-0000-4000-8000-0000000000d2', 'فستان سهرة', 5)
$$, '42501', NULL, 'never another shop''s figure');
SELECT throws_ok($$
  INSERT INTO public.garment_fabric_defaults (tenant_id, garment_type, meters)
  VALUES ('a0000000-0000-4000-8000-0000000000d1', 'تنورة', 0)
$$, '23514', NULL, 'a figure above zero');
SELECT lives_ok($$
  INSERT INTO public.garment_fabric_defaults (tenant_id, garment_type, meters)
  VALUES ('a0000000-0000-4000-8000-0000000000d1', 'عباية', 3.75)
  ON CONFLICT (tenant_id, garment_type) DO UPDATE SET meters = EXCLUDED.meters
$$, 'changing it replaces the figure (one per garment)');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
