-- seen-trial-skip-setup-task.md, phase 1: a shop on the free plan starts without the setup screen.
--   * start_trial_shop(p_vertical, p_starter): the owner's activity from sign-up, its modules and its
--     starter kit; no PIN yet; the setup stays unfinished (onboarding_step unchanged). Once only.
--   * complete_onboarding works the modules out again only when the activity changes in that save.
--   * get_session_identity: the shop's plan price, and whether its setup is unfinished.
--   * A new women's workshop measures in centimetres (the founder, 2026-12-27); every other shop keeps the column's inch.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/start_trial_shop_test.sql
BEGIN;
SELECT plan(30);

-- The test decides which activities are open (rolled back with the rest).
UPDATE public.verticals SET readiness = 'ready' WHERE key = 'womens_tailoring';
UPDATE public.verticals SET readiness = 'coming_soon' WHERE key = 'furniture';

-- A: just signed up (step 1). B: setup finished (step 4), with a manager. C, D: unfinished, for complete_onboarding.
SET session_replication_role = replica;
INSERT INTO public.users (id, email, display_name, phone) VALUES
  ('d7700000-0000-4000-8000-000000000001', 'ts-a@example.invalid', 'مالك أ', ''),
  ('d7700000-0000-4000-8000-000000000002', 'ts-b@example.invalid', 'مالك ب', ''),
  ('d7700000-0000-4000-8000-000000000003', 'ts-c@example.invalid', 'مالك ج', ''),
  ('d7700000-0000-4000-8000-000000000004', 'ts-d@example.invalid', 'مالك د', ''),
  ('d7700000-0000-4000-8000-000000000005', 'ts-m@example.invalid', 'مدير ب', ''),
  ('d7700000-0000-4000-8000-000000000006', 'ts-n@example.invalid', 'مدير أ', ''),
  ('d7700000-0000-4000-8000-000000000007', 'ts-e@example.invalid', 'مالك هـ', '');
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, plan_id, inventory_strategy, enabled_modules) VALUES
  ('a7700000-0000-4000-8000-000000000001', 'مالك أ', 'ts-a@example.invalid', 'd7700000-0000-4000-8000-000000000001', '', 'active', true, 'mens_tailoring', 'free', 'centralized', '["pos","orders"]'),
  ('a7700000-0000-4000-8000-000000000002', 'محل ب',  'ts-b@example.invalid', 'd7700000-0000-4000-8000-000000000002', '', 'active', true, 'mens_tailoring', 'free', 'centralized', '["pos","orders"]'),
  ('a7700000-0000-4000-8000-000000000003', 'مالك ج', 'ts-c@example.invalid', 'd7700000-0000-4000-8000-000000000003', '', 'active', true, 'mens_tailoring', 'free', 'centralized', '["orders"]'),
  ('a7700000-0000-4000-8000-000000000004', 'مالك د', 'ts-d@example.invalid', 'd7700000-0000-4000-8000-000000000004', '', 'active', true, 'mens_tailoring', 'free', 'centralized', '["orders"]'),
  ('a7700000-0000-4000-8000-000000000007', 'مالك هـ', 'ts-e@example.invalid', 'd7700000-0000-4000-8000-000000000007', '', 'active', true, 'mens_tailoring', 'free', 'centralized', '["pos", "orders", "inventory", "invoicing", "customers"]');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b7700000-0000-4000-8000-000000000001', 'a7700000-0000-4000-8000-000000000001', 'Main', '', true),
  ('b7700000-0000-4000-8000-000000000002', 'a7700000-0000-4000-8000-000000000002', 'Main', '', true),
  ('b7700000-0000-4000-8000-000000000003', 'a7700000-0000-4000-8000-000000000003', 'Main', '', true),
  ('b7700000-0000-4000-8000-000000000004', 'a7700000-0000-4000-8000-000000000004', 'Main', '', true),
  ('b7700000-0000-4000-8000-000000000007', 'a7700000-0000-4000-8000-000000000007', 'Main', '', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id, must_change_pin) VALUES
  ('c7700000-0000-4000-8000-000000000001', 'a7700000-0000-4000-8000-000000000001', 'd7700000-0000-4000-8000-000000000001', 'مالك أ', 'ts-a@example.invalid', 'owner', NULL, 'active', 'b7700000-0000-4000-8000-000000000001', true),
  ('c7700000-0000-4000-8000-000000000002', 'a7700000-0000-4000-8000-000000000002', 'd7700000-0000-4000-8000-000000000002', 'مالك ب', 'ts-b@example.invalid', 'owner', NULL, 'active', 'b7700000-0000-4000-8000-000000000002', false),
  ('c7700000-0000-4000-8000-000000000003', 'a7700000-0000-4000-8000-000000000003', 'd7700000-0000-4000-8000-000000000003', 'مالك ج', 'ts-c@example.invalid', 'owner', NULL, 'active', 'b7700000-0000-4000-8000-000000000003', true),
  ('c7700000-0000-4000-8000-000000000004', 'a7700000-0000-4000-8000-000000000004', 'd7700000-0000-4000-8000-000000000004', 'مالك د', 'ts-d@example.invalid', 'owner', NULL, 'active', 'b7700000-0000-4000-8000-000000000004', true),
  ('c7700000-0000-4000-8000-000000000005', 'a7700000-0000-4000-8000-000000000002', 'd7700000-0000-4000-8000-000000000005', 'مدير ب', 'ts-m@example.invalid', 'admin', NULL, 'active', 'b7700000-0000-4000-8000-000000000002', false),
  ('c7700000-0000-4000-8000-000000000006', 'a7700000-0000-4000-8000-000000000001', 'd7700000-0000-4000-8000-000000000006', 'مدير أ', 'ts-n@example.invalid', 'admin', NULL, 'active', 'b7700000-0000-4000-8000-000000000001', false),
  ('c7700000-0000-4000-8000-000000000007', 'a7700000-0000-4000-8000-000000000007', 'd7700000-0000-4000-8000-000000000007', 'مالك هـ', 'ts-e@example.invalid', 'owner', NULL, 'active', 'b7700000-0000-4000-8000-000000000007', true);
INSERT INTO public.tailor_requests (name, phone, email, uid, tenant_id, status, onboarding_step) VALUES
  ('مالك أ', '', 'ts-a@example.invalid', 'd7700000-0000-4000-8000-000000000001', 'a7700000-0000-4000-8000-000000000001', 'approved', 1),
  ('مالك ب', '', 'ts-b@example.invalid', 'd7700000-0000-4000-8000-000000000002', 'a7700000-0000-4000-8000-000000000002', 'approved', 4),
  ('مالك ج', '', 'ts-c@example.invalid', 'd7700000-0000-4000-8000-000000000003', 'a7700000-0000-4000-8000-000000000003', 'approved', 1),
  ('مالك د', '', 'ts-d@example.invalid', 'd7700000-0000-4000-8000-000000000004', 'a7700000-0000-4000-8000-000000000004', 'approved', 1),
  ('مالك هـ', '', 'ts-e@example.invalid', 'd7700000-0000-4000-8000-000000000007', 'a7700000-0000-4000-8000-000000000007', 'approved', 1);
SET session_replication_role = DEFAULT;

SELECT ok(NOT has_function_privilege('anon', 'public.start_trial_shop(text, boolean)', 'execute'), 'start_trial_shop: not for visitors');
SELECT ok(has_function_privilege('authenticated', 'public.start_trial_shop(text, boolean)', 'execute'), 'start_trial_shop: for a signed-in owner');
SELECT ok(NOT has_function_privilege('anon', 'public.app_shop_setup_pending(uuid)', 'execute'), 'app_shop_setup_pending: not for visitors');

SET LOCAL ROLE authenticated;

-- A: the activity from sign-up.
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000001","email":"ts-a@example.invalid"}';
SELECT throws_ok($$ SELECT public.start_trial_shop('no_such_activity', false) $$, '22023', NULL, 'an unknown activity is refused');
SELECT throws_ok($$ SELECT public.start_trial_shop('furniture', false) $$, '22023', NULL, 'an activity that is not open yet is refused');
SELECT is((SELECT (public.start_trial_shop('womens_tailoring', false))->>'applied'), 'true', 'the owner''s activity is saved');
RESET ROLE;

SELECT is((SELECT vertical FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000001'), 'womens_tailoring', 'the shop has its activity');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000001'),
  public.app_starting_modules('womens_tailoring'), 'and the modules of that activity');
SELECT is((SELECT measurement_unit FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000001'), 'cm',
  'a new women''s workshop measures in centimetres');
SELECT is((SELECT must_change_pin FROM public.staff WHERE id = 'c7700000-0000-4000-8000-000000000001'), false, 'no PIN asked yet');
SELECT is((SELECT onboarding_step FROM public.tailor_requests WHERE uid = 'd7700000-0000-4000-8000-000000000001')::int, 1,
  'the setup stays unfinished');

-- Once only: after the first order nothing changes.
SET session_replication_role = replica;
INSERT INTO public.orders (tenant_id, customer_name, order_number, delivery_date, status, total_amount, created_at) VALUES
  ('a7700000-0000-4000-8000-000000000001', 'عميل', 1, now(), 'cutting', 100, now());
SET session_replication_role = DEFAULT;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000001","email":"ts-a@example.invalid"}';
SELECT is((SELECT (public.start_trial_shop('mens_tailoring', false))->>'applied'), 'false', 'a second call, after an order, changes nothing');
-- B: setup finished, nothing changes either.
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000002","email":"ts-b@example.invalid"}';
SELECT is((SELECT (public.start_trial_shop('womens_tailoring', false))->>'applied'), 'false', 'a shop whose setup is finished is left alone');
-- B's manager owns no shop: refused.
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000005","email":"ts-m@example.invalid"}';
SELECT throws_ok($$ SELECT public.start_trial_shop('womens_tailoring', false) $$, '42501', NULL, 'someone who owns no shop is refused');
RESET ROLE;
SELECT is((SELECT vertical FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000001'), 'womens_tailoring', 'A kept its activity');
SELECT is((SELECT vertical FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000002'), 'mens_tailoring', 'B kept its activity');
SELECT is((SELECT measurement_unit FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000002'), 'inch', 'and its unit');

-- The identity: the plan's price, and whether the shop's setup is unfinished -- for its manager too.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000001","email":"ts-a@example.invalid"}';
SELECT is((public.get_session_identity()->'tenant'->>'plan_price')::numeric, 0::numeric, 'the identity has the plan''s price');
SELECT is((public.get_session_identity()->'tenant'->>'setup_pending'), 'true', 'and says the owner''s setup is unfinished');
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000006","email":"ts-n@example.invalid"}';
SELECT is((public.get_session_identity()->'tenant'->>'setup_pending'), 'true', 'A''s manager sees it unfinished too');
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000005","email":"ts-m@example.invalid"}';
SELECT is((public.get_session_identity()->'tenant'->>'setup_pending'), 'false', 'B''s manager: finished');
SELECT is(public.app_shop_setup_pending('a7700000-0000-4000-8000-000000000001'), false, 'and is told nothing about another shop');

-- complete_onboarding: the same activity keeps the modules the owner chose; a new one starts again.
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000003","email":"ts-c@example.invalid","user_metadata":{"full_name":"مالك ج"}}';
SELECT lives_ok($$ SELECT public.complete_onboarding('{"shopName":"محل ج","address":"شارع 1","city":"الرياض","taxStatus":"unregistered","vertical":"mens_tailoring"}'::jsonb) $$,
  'C finishes its setup with the same activity');
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000004","email":"ts-d@example.invalid","user_metadata":{"full_name":"مالك د"}}';
SELECT lives_ok($$ SELECT public.complete_onboarding('{"shopName":"محل د","address":"شارع 2","city":"جدة","taxStatus":"unregistered","vertical":"womens_tailoring"}'::jsonb) $$,
  'D finishes its setup with another activity');
-- E never went through start_trial_shop: its modules are still the column's default.
SET LOCAL request.jwt.claims = '{"sub":"d7700000-0000-4000-8000-000000000007","email":"ts-e@example.invalid","user_metadata":{"full_name":"مالك هـ"}}';
SELECT lives_ok($$ SELECT public.complete_onboarding('{"shopName":"محل هـ","address":"شارع 3","city":"الدمام","taxStatus":"unregistered","vertical":"mens_tailoring"}'::jsonb) $$,
  'E finishes its setup');
RESET ROLE;
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000003'), '["orders"]'::jsonb,
  'C keeps the modules it chose before');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000004'),
  public.app_starting_modules('womens_tailoring'), 'D starts with its new activity''s modules');
SELECT is((SELECT measurement_unit FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000004'), 'cm',
  'D, a women''s workshop from its setup, measures in centimetres');
SELECT is((SELECT measurement_unit FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000003'), 'inch',
  'C, a men''s shop, keeps the inch');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a7700000-0000-4000-8000-000000000007'),
  public.app_starting_modules('mens_tailoring'), 'E''s default modules are worked out from its activity, as before');

SELECT * FROM finish();
ROLLBACK;
