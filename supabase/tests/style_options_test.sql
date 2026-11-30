-- seen-measurement-templates-task.md, phase 5: the shop's tailoring options
-- (hidden, ordered, its own with a name and a picture), and «طقطق» on the
-- closure enum.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/style_options_test.sql
BEGIN;
SELECT plan(8);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ad100000-0000-4000-8000-000000000001', 'Style Shop', 'so-shop@example.invalid', '0500013001', 'active', true, 'mens_tailoring'),
  ('ad100000-0000-4000-8000-000000000002', 'Other Shop', 'so-other@example.invalid', '0500013002', 'active', true, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bd100000-0000-4000-8000-000000000001', 'ad100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cd100000-0000-4000-8000-000000000001', 'ad100000-0000-4000-8000-000000000001', 'dd100000-0000-4000-8000-000000000001', 'Owner', 'so-own@example.invalid', 'owner', NULL, 'active', 'bd100000-0000-4000-8000-000000000001'),
  ('cd100000-0000-4000-8000-000000000002', 'ad100000-0000-4000-8000-000000000001', 'dd100000-0000-4000-8000-000000000002', 'Tailor', 'so-tailor@example.invalid', 'tailor', NULL, 'active', 'bd100000-0000-4000-8000-000000000001');
INSERT INTO public.tenant_style_options (tenant_id, group_key, option_key, kind, label_ar) VALUES
  ('ad100000-0000-4000-8000-000000000002', 'collarType', 'c_other1', 'custom', 'ياقة محل آخر');
SET session_replication_role = DEFAULT;

SELECT ok('snaps' = ANY (enum_range(NULL::public.closure_type)::text[]), '«طقطق» is a closure the order line accepts');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd100000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  INSERT INTO public.tenant_style_options (tenant_id, group_key, option_key, kind, hidden)
  VALUES ('ad100000-0000-4000-8000-000000000001', 'collarType', 'mandarin2', 'builtin', true)
$$, 'the owner hides a built-in option');
SELECT lives_ok($$
  INSERT INTO public.tenant_style_options (tenant_id, group_key, option_key, kind, label_ar, image_url, sort)
  VALUES ('ad100000-0000-4000-8000-000000000001', 'collarType', 'c_ab12cd', 'custom', 'ياقة المحل', 'https://example.invalid/x.webp', 3)
$$, 'and adds its own, with a name and a picture');
SELECT is((SELECT count(*) FROM public.tenant_style_options), 2::bigint, 'the shop reads its own options only');
SELECT throws_ok($$
  INSERT INTO public.tenant_style_options (tenant_id, group_key, option_key, kind)
  VALUES ('ad100000-0000-4000-8000-000000000001', 'pocketShape', 'c_noname', 'custom')
$$, '23514', NULL, 'its own option needs its Arabic name');
SELECT throws_ok($$
  INSERT INTO public.tenant_style_options (tenant_id, group_key, option_key, kind, label_ar)
  VALUES ('ad100000-0000-4000-8000-000000000001', 'closureType', 'c_close1', 'custom', 'إغلاق')
$$, '23514', NULL, 'not on a database enum group (collar padding, closure, its visibility)');
SELECT throws_ok($$
  INSERT INTO public.tenant_style_options (tenant_id, group_key, option_key, kind, label_ar)
  VALUES ('ad100000-0000-4000-8000-000000000001', 'sleeves', 'c_x12345', 'custom', 'x')
$$, '23514', NULL, 'only the known groups');

SET LOCAL request.jwt.claims = '{"sub":"dd100000-0000-4000-8000-000000000002"}';
SELECT throws_ok($$
  INSERT INTO public.tenant_style_options (tenant_id, group_key, option_key, kind, label_ar)
  VALUES ('ad100000-0000-4000-8000-000000000001', 'cuffType', 'c_tail12', 'custom', 'كبك')
$$, '42501', NULL, 'a tailor (no settings permission) changes nothing');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
