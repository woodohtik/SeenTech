-- seen-open-verticals-task.md, wave 3 (item 3): the shop's size system
-- (letters, numbers or its own list) and the metres a piece of each size
-- takes; the specialty line's old free-text size fields give way to the matrix.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/size_settings_test.sql
BEGIN;
SELECT plan(5);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ab100000-0000-4000-8000-000000000001', 'Uniform Shop', 'uni-shop@example.invalid', '0500011001', 'active', true, 'specialty_clothing'),
  ('ab100000-0000-4000-8000-000000000002', 'Other Shop', 'uni-other@example.invalid', '0500011002', 'active', true, 'specialty_clothing');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bb100000-0000-4000-8000-000000000001', 'ab100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cb100000-0000-4000-8000-000000000001', 'ab100000-0000-4000-8000-000000000001', 'db100000-0000-4000-8000-000000000001', 'Owner', 'uni-own@example.invalid', 'owner', NULL, 'active', 'bb100000-0000-4000-8000-000000000001');
INSERT INTO public.size_settings (tenant_id, system) VALUES ('ab100000-0000-4000-8000-000000000002', 'numbers');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"db100000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  INSERT INTO public.size_settings (tenant_id, system, custom_sizes, meters_per_size)
  VALUES ('ab100000-0000-4000-8000-000000000001', 'custom', ARRAY['4', '6', '8'], '{"4": 0.9, "6": 1.0}')
$$, 'the owner sets a custom list with metres per size');
SELECT is((SELECT system FROM public.size_settings), 'custom', 'and reads only the own shop''s');
SELECT throws_ok($$
  UPDATE public.size_settings SET system = 'roman' WHERE tenant_id = 'ab100000-0000-4000-8000-000000000001'
$$, '23514', NULL, 'letters, numbers or custom only');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.vertical_field_schemas WHERE vertical_key = 'specialty_clothing' AND field_key IN ('quantity', 'size_range')), 0::bigint,
  'the specialty line has no free-text sizes or quantity field any more');
SELECT is((SELECT count(*) FROM public.vertical_field_schemas WHERE vertical_key = 'specialty_clothing' AND field_key = 'uniform_type'), 1::bigint,
  'its other fields stay');
SELECT * FROM finish();
ROLLBACK;
