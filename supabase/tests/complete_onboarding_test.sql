-- seen-full-live-audit-2026-12-02-task.md, H1 point 6, M1, M2, M3:
-- public.complete_onboarding saves the setup screen in one transaction, under
-- the caller's own row security.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/complete_onboarding_test.sql
BEGIN;
SELECT plan(19);

-- Two accounts as sign-up leaves them (a shop, its branch, its owner), and a
-- third with no shop behind it.
SET session_replication_role = replica;
INSERT INTO public.users (id, email, display_name, phone) VALUES
  ('db100000-0000-4000-8000-000000000001', 'ob-one@example.invalid',   'سالم المالك', ''),
  ('db100000-0000-4000-8000-000000000002', 'ob-two@example.invalid',   'فهد المالك',  ''),
  ('db100000-0000-4000-8000-000000000003', 'ob-three@example.invalid', 'ناصر المالك', '');
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, is_tax_enabled, default_tax_rate, plan_id, inventory_strategy) VALUES
  ('ab100000-0000-4000-8000-000000000001', 'سالم المالك', 'ob-one@example.invalid', 'db100000-0000-4000-8000-000000000001', '', 'active', true, 'mens_tailoring', false, 15, 'free', 'centralized'),
  ('ab100000-0000-4000-8000-000000000002', 'فهد المالك',  'ob-two@example.invalid', 'db100000-0000-4000-8000-000000000002', '', 'active', true, 'mens_tailoring', false, 15, 'free', 'centralized');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bb100000-0000-4000-8000-000000000001', 'ab100000-0000-4000-8000-000000000001', 'Main', '', true),
  ('bb100000-0000-4000-8000-000000000002', 'ab100000-0000-4000-8000-000000000002', 'Main', '', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cb100000-0000-4000-8000-000000000001', 'ab100000-0000-4000-8000-000000000001', 'db100000-0000-4000-8000-000000000001', 'سالم المالك', 'ob-one@example.invalid', 'owner', NULL, 'active', 'bb100000-0000-4000-8000-000000000001'),
  ('cb100000-0000-4000-8000-000000000002', 'ab100000-0000-4000-8000-000000000002', 'db100000-0000-4000-8000-000000000002', 'فهد المالك',  'ob-two@example.invalid', 'owner', NULL, 'active', 'bb100000-0000-4000-8000-000000000002');
SET session_replication_role = DEFAULT;

SELECT ok(NOT has_function_privilege('anon', 'public.complete_onboarding(jsonb)', 'execute'), 'not for visitors');
SELECT ok(NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.complete_onboarding(jsonb)'::regprocedure),
  'it runs with the caller''s own rights');

SET LOCAL ROLE authenticated;

-- M1: registered for VAT without the number is refused, and nothing is written.
SET LOCAL request.jwt.claims = '{"sub":"db100000-0000-4000-8000-000000000001","email":"ob-one@example.invalid","user_metadata":{"full_name":"سالم المالك"}}';
SELECT throws_ok($$
  SELECT public.complete_onboarding('{"shopName":"محل سالم","address":"شارع العليا 12","city":"الرياض","taxStatus":"registered","taxNumber":""}'::jsonb)
$$, '22023', NULL, 'registered for VAT needs the VAT number');
SELECT is((SELECT name FROM public.tenants WHERE id = 'ab100000-0000-4000-8000-000000000001'), 'سالم المالك',
  'a refused setup wrote nothing');

-- H1: two shops, the same default choice, one after the other.
SELECT is(
  public.complete_onboarding('{"shopName":"محل سالم","address":"شارع العليا 12","city":"الرياض","phone":"+966500016001","taxStatus":"registered","taxNumber":"300000000000003","inventoryStrategy":"decentralized","vertical":"mens_tailoring"}'::jsonb),
  'ab100000-0000-4000-8000-000000000001'::uuid, 'the first shop finishes its setup');
SET LOCAL request.jwt.claims = '{"sub":"db100000-0000-4000-8000-000000000002","email":"ob-two@example.invalid","user_metadata":{"full_name":"فهد المالك"}}';
SELECT is(
  public.complete_onboarding('{"shopName":"محل فهد","address":"شارع التحلية 7","city":"جدة","phone":"+966500016002","taxStatus":"registered","taxNumber":"300000000000003","inventoryStrategy":"decentralized","vertical":"mens_tailoring"}'::jsonb),
  'ab100000-0000-4000-8000-000000000002'::uuid, 'and the second, registered for VAT too');

-- An account with no shop behind it gets one; not registered needs no number.
SET LOCAL request.jwt.claims = '{"sub":"db100000-0000-4000-8000-000000000003","email":"ob-three@example.invalid","user_metadata":{"full_name":"ناصر المالك"}}';
SELECT lives_ok($$
  SELECT public.complete_onboarding('{"shopName":"محل ناصر","address":"طريق الملك فهد","city":"الدمام","taxStatus":"unregistered","taxNumber":""}'::jsonb)
$$, 'an account with no shop is given one, not registered for VAT');
RESET ROLE;

SELECT is((SELECT count(*) FROM public.tenants WHERE id::text LIKE 'ab100000-%' AND is_tax_enabled AND legacy_id IS NULL AND name LIKE 'محل %'), 2::bigint,
  'both shops: named, VAT on, nothing in legacy_id');
SELECT is((SELECT city FROM public.tenants WHERE id = 'ab100000-0000-4000-8000-000000000002'), 'جدة', 'M2: the city is saved');
SELECT is((SELECT vat_number FROM public.tenants WHERE id = 'ab100000-0000-4000-8000-000000000001'), '300000000000003', 'the VAT number is saved');
SELECT is((SELECT inventory_strategy FROM public.tenants WHERE id = 'ab100000-0000-4000-8000-000000000001'), 'decentralized', 'the stock choice is saved');
SELECT is((SELECT name FROM public.staff WHERE id = 'cb100000-0000-4000-8000-000000000001'), 'سالم المالك',
  'M3: the owner keeps their own name, not the shop''s');
SELECT is((SELECT must_change_pin FROM public.staff WHERE id = 'cb100000-0000-4000-8000-000000000001'), true, 'the owner sets a PIN next');
SELECT is((SELECT location FROM public.branches WHERE id = 'bb100000-0000-4000-8000-000000000002'), 'شارع التحلية 7', 'the main branch takes the address');
SELECT is((SELECT count(*) FROM public.tailor_requests WHERE uid::text LIKE 'db100000-%' AND onboarding_step = 4), 3::bigint,
  'the setup is marked finished for all three');

-- seen-simplified-invoice-no-trn-task.md, Q2 (the founder, 10 December): every new
-- shop starts with VAT on, 15% inclusive -- a VAT number is no longer needed for it.
SELECT is((SELECT count(*) FROM public.tenants WHERE owner_uid = 'db100000-0000-4000-8000-000000000003' AND name = 'محل ناصر' AND is_tax_enabled AND city = 'الدمام'), 1::bigint,
  'the third account has its shop, VAT on without a number (Q2)');
SELECT is((SELECT count(*) FROM public.branches b JOIN public.tenants t ON t.id = b.tenant_id
            WHERE t.owner_uid = 'db100000-0000-4000-8000-000000000003' AND b.is_main), 1::bigint, 'with a main branch');
SELECT is((SELECT name || '/' || role FROM public.staff WHERE uid = 'db100000-0000-4000-8000-000000000003'), 'ناصر المالك/owner',
  'and its owner, under their own name');

-- Not signed in: refused.
SET LOCAL request.jwt.claims = '{}';
SELECT throws_ok($$ SELECT public.complete_onboarding('{"shopName":"x shop","taxStatus":"unregistered"}'::jsonb) $$,
  '28000', NULL, 'nobody signed in, nothing saved');

SELECT * FROM finish();
ROLLBACK;
