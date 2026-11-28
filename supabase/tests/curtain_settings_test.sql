-- seen-open-verticals-task.md, wave 2 (item 3): the curtain calculator's hem
-- defaults come from the shop's settings (top, bottom, each side, in cm).
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/curtain_settings_test.sql
BEGIN;
SELECT plan(4);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a8800000-0000-4000-8000-000000000001', 'Curtain Shop', 'cur-shop@example.invalid', '0500008801', 'active', true, 'furniture'),
  ('a8800000-0000-4000-8000-000000000002', 'Other Shop', 'cur-other@example.invalid', '0500008802', 'active', true, 'furniture');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b8800000-0000-4000-8000-000000000001', 'a8800000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c8800000-0000-4000-8000-000000000001', 'a8800000-0000-4000-8000-000000000001', 'd8800000-0000-4000-8000-000000000001', 'Owner', 'cur-own@example.invalid', 'owner', NULL, 'active', 'b8800000-0000-4000-8000-000000000001'),
  ('c8800000-0000-4000-8000-000000000002', 'a8800000-0000-4000-8000-000000000001', 'd8800000-0000-4000-8000-000000000002', 'Cashier', 'cur-cash@example.invalid', 'cashier', NULL, 'active', 'b8800000-0000-4000-8000-000000000001');
INSERT INTO public.curtain_settings (tenant_id, top_hem_cm, bottom_hem_cm, side_hem_cm) VALUES ('a8800000-0000-4000-8000-000000000002', 30, 30, 30);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d8800000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  INSERT INTO public.curtain_settings (tenant_id, top_hem_cm, bottom_hem_cm, side_hem_cm)
  VALUES ('a8800000-0000-4000-8000-000000000001', 20, 25, 6)
$$, 'the owner sets the hems');
SELECT is((SELECT top_hem_cm || '/' || bottom_hem_cm || '/' || side_hem_cm FROM public.curtain_settings), '20/25/6',
  'and reads only the own shop''s');
SET LOCAL request.jwt.claims = '{"sub":"d8800000-0000-4000-8000-000000000002"}';
SELECT is((SELECT count(*) FROM public.curtain_settings), 1::bigint, 'the cashier reads them (the calculator needs them)');
UPDATE public.curtain_settings SET top_hem_cm = 99 WHERE tenant_id = 'a8800000-0000-4000-8000-000000000001';
SELECT is((SELECT top_hem_cm FROM public.curtain_settings), 20::numeric, 'but cannot change them (the update touches nothing)');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
