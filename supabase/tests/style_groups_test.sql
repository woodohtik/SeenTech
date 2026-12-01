-- seen-splash-pickers-style-groups-google-signup-task.md, phase 4: a shop
-- hides a whole tailoring group (public.tenant_style_groups). No rows: every
-- group shown. Read by the shop's members, written with the settings
-- permission, never across shops.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/style_groups_test.sql
BEGIN;
SELECT plan(10);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ae100000-0000-4000-8000-000000000001', 'Groups Shop', 'sg-shop@example.invalid', '0500014001', 'active', true, 'mens_tailoring'),
  ('ae100000-0000-4000-8000-000000000002', 'Other Shop', 'sg-other@example.invalid', '0500014002', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('be100000-0000-4000-8000-000000000001', 'ae100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('ce100000-0000-4000-8000-000000000001', 'ae100000-0000-4000-8000-000000000001', 'de100000-0000-4000-8000-000000000001', 'Owner', 'sg-own@example.invalid', 'owner', NULL, 'active', 'be100000-0000-4000-8000-000000000001'),
  ('ce100000-0000-4000-8000-000000000002', 'ae100000-0000-4000-8000-000000000001', 'de100000-0000-4000-8000-000000000002', 'Tailor', 'sg-tailor@example.invalid', 'tailor', NULL, 'active', 'be100000-0000-4000-8000-000000000001');
INSERT INTO public.tenant_style_groups (tenant_id, group_key, hidden) VALUES
  ('ae100000-0000-4000-8000-000000000002', 'collarType', true);
SET session_replication_role = DEFAULT;

SELECT has_pk('public', 'tenant_style_groups', 'one row per shop and group');
SELECT col_default_is('public', 'tenant_style_groups', 'hidden', 'false', 'a group is shown unless the shop hides it');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"de100000-0000-4000-8000-000000000001"}';
SELECT is((SELECT count(*) FROM public.tenant_style_groups), 0::bigint, 'the shop reads its own groups only (the other shop''s hidden collar not seen)');
SELECT lives_ok($$
  INSERT INTO public.tenant_style_groups (tenant_id, group_key, hidden)
  VALUES ('ae100000-0000-4000-8000-000000000001', 'collarType', true)
$$, 'the owner hides «نوع الرقبة»');
SELECT lives_ok($$
  UPDATE public.tenant_style_groups SET hidden = false
   WHERE tenant_id = 'ae100000-0000-4000-8000-000000000001' AND group_key = 'collarType'
$$, 'and shows it again');
SELECT is((SELECT hidden FROM public.tenant_style_groups WHERE group_key = 'collarType'), false, 'shown');
SELECT throws_ok($$
  INSERT INTO public.tenant_style_groups (tenant_id, group_key, hidden)
  VALUES ('ae100000-0000-4000-8000-000000000001', 'sleeves', true)
$$, '23514', NULL, 'only the 13 tailoring groups');
SELECT throws_ok($$
  INSERT INTO public.tenant_style_groups (tenant_id, group_key, hidden)
  VALUES ('ae100000-0000-4000-8000-000000000002', 'cuffType', true)
$$, '42501', NULL, 'never another shop''s');

SET LOCAL request.jwt.claims = '{"sub":"de100000-0000-4000-8000-000000000002"}';
SELECT is((SELECT count(*) FROM public.tenant_style_groups), 1::bigint, 'a tailor reads the shop''s groups (the order form needs them)');
SELECT throws_ok($$
  INSERT INTO public.tenant_style_groups (tenant_id, group_key, hidden)
  VALUES ('ae100000-0000-4000-8000-000000000001', 'cuffType', true)
$$, '42501', NULL, 'a tailor (no settings permission) changes nothing');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
