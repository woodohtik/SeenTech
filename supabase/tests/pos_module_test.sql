-- seen-remove-pos-mens-tailoring-task.md, phase 5 (20270218000000_pos_module_owner_option.sql,
-- 20270218000001_pos_module_lock_mens_shops.sql):
--  * the lock: a men's tailoring shop that sold from the selling screen in the last 90 days
--    keeps it, the others lose it, and every men's shop has its modules written out;
--  * no shop of another activity changes (a fabric store, a women's workshop);
--  * the way back gives every shop exactly what it had, even after its owner changed it;
--  * «بيع المنتجات الجاهزة (نقطة البيع)» is the owner's option only: not a cashier, not an
--    employee who unlocked the owner's device by PIN, not the row written directly; each
--    change has its line in the shop's operations log;
--  * a new men's shop starts without the selling screen, a new fabric store with it;
--  * the selling and money functions do not look at the module (a sale saved on a device
--    before the lock still syncs after it).
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/pos_module_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(49);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('d0500000-0000-4000-8000-000000000001', 'pm-recent@example.invalid'),
  ('d0500000-0000-4000-8000-000000000002', 'pm-old@example.invalid'),
  ('d0500000-0000-4000-8000-000000000003', 'pm-none@example.invalid'),
  ('d0500000-0000-4000-8000-000000000004', 'pm-fabric@example.invalid'),
  ('d0500000-0000-4000-8000-000000000005', 'pm-womens@example.invalid'),
  ('d0500000-0000-4000-8000-000000000006', 'pm-cashier@example.invalid'),
  ('d0500000-0000-4000-8000-000000000007', 'pm-new-mens@example.invalid'),
  ('d0500000-0000-4000-8000-000000000008', 'pm-new-fabric@example.invalid'),
  ('d0500000-0000-4000-8000-0000000000f1', 'pm-admin@example.invalid');
INSERT INTO public.users (id, email, display_name, phone) VALUES
  ('d0500000-0000-4000-8000-000000000001', 'pm-recent@example.invalid', 'Recent', ''),
  ('d0500000-0000-4000-8000-000000000002', 'pm-old@example.invalid', 'Old', ''),
  ('d0500000-0000-4000-8000-000000000003', 'pm-none@example.invalid', 'None', ''),
  ('d0500000-0000-4000-8000-000000000004', 'pm-fabric@example.invalid', 'Fabric', ''),
  ('d0500000-0000-4000-8000-000000000005', 'pm-womens@example.invalid', 'Womens', ''),
  ('d0500000-0000-4000-8000-000000000006', 'pm-cashier@example.invalid', 'Cashier', ''),
  ('d0500000-0000-4000-8000-0000000000f1', 'pm-admin@example.invalid', 'Admin', '');
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('d0500000-0000-4000-8000-0000000000f1', 'Admin', 'pm-admin@example.invalid', 'super_admin', true, false);
-- Three men's shops (sold lately; sold long ago; never sold, nothing saved), a fabric store, a women's workshop.
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial, enabled_modules) VALUES
  ('a0500000-0000-4000-8000-000000000001', 'PM Recent', 'pm-recent@example.invalid', 'd0500000-0000-4000-8000-000000000001', '0500018001', 'active', true, 'mens_tailoring',   'active', false, '["pos","orders","inventory","invoicing","customers"]'),
  ('a0500000-0000-4000-8000-000000000002', 'PM Old',    'pm-old@example.invalid',    'd0500000-0000-4000-8000-000000000002', '0500018002', 'active', true, 'mens_tailoring',   'active', false, '["pos","orders","inventory","invoicing","customers"]'),
  ('a0500000-0000-4000-8000-000000000003', 'PM None',   'pm-none@example.invalid',   'd0500000-0000-4000-8000-000000000003', '0500018003', 'active', true, 'mens_tailoring',   'active', false, '[]'),
  ('a0500000-0000-4000-8000-000000000004', 'PM Fabric', 'pm-fabric@example.invalid', 'd0500000-0000-4000-8000-000000000004', '0500018004', 'active', true, 'fabric_store',     'active', false, '["pos","orders","inventory","invoicing","customers"]'),
  ('a0500000-0000-4000-8000-000000000005', 'PM Womens', 'pm-womens@example.invalid', 'd0500000-0000-4000-8000-000000000005', '0500018005', 'active', true, 'womens_tailoring', 'active', false, '["pos","orders","inventory","invoicing","customers"]');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0500000-0000-4000-8000-000000000001', 'a0500000-0000-4000-8000-000000000001', 'Main', 'x', true),
  ('b0500000-0000-4000-8000-000000000002', 'a0500000-0000-4000-8000-000000000002', 'Main', 'x', true),
  ('b0500000-0000-4000-8000-000000000003', 'a0500000-0000-4000-8000-000000000003', 'Main', 'x', true),
  ('b0500000-0000-4000-8000-000000000004', 'a0500000-0000-4000-8000-000000000004', 'Main', 'x', true),
  ('b0500000-0000-4000-8000-000000000005', 'a0500000-0000-4000-8000-000000000005', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c0500000-0000-4000-8000-000000000001', 'a0500000-0000-4000-8000-000000000001', 'd0500000-0000-4000-8000-000000000001', 'Recent',  'pm-recent@example.invalid',  'owner',   NULL, 'active', 'b0500000-0000-4000-8000-000000000001'),
  ('c0500000-0000-4000-8000-000000000002', 'a0500000-0000-4000-8000-000000000002', 'd0500000-0000-4000-8000-000000000002', 'Old',     'pm-old@example.invalid',     'owner',   NULL, 'active', 'b0500000-0000-4000-8000-000000000002'),
  ('c0500000-0000-4000-8000-000000000003', 'a0500000-0000-4000-8000-000000000003', 'd0500000-0000-4000-8000-000000000003', 'None',    'pm-none@example.invalid',    'owner',   NULL, 'active', 'b0500000-0000-4000-8000-000000000003'),
  ('c0500000-0000-4000-8000-000000000004', 'a0500000-0000-4000-8000-000000000004', 'd0500000-0000-4000-8000-000000000004', 'Fabric',  'pm-fabric@example.invalid',  'owner',   NULL, 'active', 'b0500000-0000-4000-8000-000000000004'),
  ('c0500000-0000-4000-8000-000000000005', 'a0500000-0000-4000-8000-000000000005', 'd0500000-0000-4000-8000-000000000005', 'Womens',  'pm-womens@example.invalid',  'owner',   NULL, 'active', 'b0500000-0000-4000-8000-000000000005'),
  ('c0500000-0000-4000-8000-000000000006', 'a0500000-0000-4000-8000-000000000002', 'd0500000-0000-4000-8000-000000000006', 'Cashier', 'pm-cashier@example.invalid', 'cashier', NULL, 'active', 'b0500000-0000-4000-8000-000000000002');
-- Selling-screen sales: one last week, one four months ago, and a tailoring order (not a sale).
INSERT INTO public.orders (id, tenant_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, kind, created_at) VALUES
  ('e0500000-0000-4000-8000-000000000001', 'a0500000-0000-4000-8000-000000000001', 'x', 990001, now(), 50, 50, 'delivered', 'pos_sale',  now() - interval '7 days'),
  ('e0500000-0000-4000-8000-000000000002', 'a0500000-0000-4000-8000-000000000002', 'x', 990002, now(), 50, 50, 'delivered', 'pos_sale',  now() - interval '120 days'),
  ('e0500000-0000-4000-8000-000000000003', 'a0500000-0000-4000-8000-000000000002', 'x', 990003, now(), 50, 50, 'delivered', 'tailoring', now() - interval '2 days');
-- The owner's device with a PIN session: the cashier's, and the owner's own.
INSERT INTO public.staff_acting_sessions (token_hash, tenant_id, auth_uid, staff_id, expires_at) VALUES
  (encode(sha256(convert_to('pm-cashier-token', 'UTF8')), 'hex'), 'a0500000-0000-4000-8000-000000000002', 'd0500000-0000-4000-8000-000000000002', 'c0500000-0000-4000-8000-000000000006', now() + interval '1 hour'),
  (encode(sha256(convert_to('pm-owner-token', 'UTF8')), 'hex'),   'a0500000-0000-4000-8000-000000000002', 'd0500000-0000-4000-8000-000000000002', 'c0500000-0000-4000-8000-000000000002', now() + interval '1 hour');
SET session_replication_role = DEFAULT;

-- The test starts as a database where the lock has not run. On one where it has (staging,
-- production) the saved values are the real lock's, and the way back would restore those,
-- not what the shops have at this moment. Inside this transaction only: the ROLLBACK at the
-- end leaves the real rows as they are.
DELETE FROM public.pos_module_backup;
CREATE TEMP TABLE _before AS SELECT id, vertical, enabled_modules FROM public.tenants;

-- The pieces.
SELECT is(public.app_starting_modules('mens_tailoring'), '["orders","inventory","invoicing","customers"]'::jsonb, 'a men''s tailoring shop starts without the selling screen');
SELECT is(public.app_starting_modules('fabric_store'), '["pos","orders","inventory","invoicing","customers"]'::jsonb, 'a fabric store starts with it');
SELECT is(public.app_starting_modules('womens_tailoring'), '["pos","orders","inventory","invoicing","customers"]'::jsonb, 'and so does every other activity');
SELECT is(public.app_modules_with_pos('["pos","orders","customers"]', false), '["orders","customers"]'::jsonb, 'taking pos out keeps the rest as it was');
SELECT is(public.app_modules_with_pos('["orders","customers"]', true), '["pos","orders","customers"]'::jsonb, 'putting it in keeps the rest as it was');
SELECT is(public.app_modules_with_pos('[]', false), '["orders","inventory","invoicing","customers"]'::jsonb, 'nothing saved is the five defaults, written out');
SELECT ok(NOT has_function_privilege('authenticated', 'public.app_pos_module_lock_apply()', 'execute')
      AND NOT has_function_privilege('authenticated', 'public.app_pos_module_lock_revert()', 'execute'), 'a shop cannot run the lock or its way back');
SELECT ok(NOT has_table_privilege('authenticated', 'public.pos_module_backup', 'select'), 'nor read what was saved for other shops');

-- The lock.
SELECT lives_ok('SELECT public.app_pos_module_lock_apply()', 'the lock runs');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a0500000-0000-4000-8000-000000000001'), '["pos","orders","inventory","invoicing","customers"]'::jsonb,
  'a men''s shop that sold from the selling screen last week keeps it');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a0500000-0000-4000-8000-000000000002'), '["orders","inventory","invoicing","customers"]'::jsonb,
  'one whose last sale was four months ago loses it (a tailoring order is not a sale)');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a0500000-0000-4000-8000-000000000003'), '["orders","inventory","invoicing","customers"]'::jsonb,
  'one that never sold loses it, and its modules are written out');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a0500000-0000-4000-8000-000000000004'), '["pos","orders","inventory","invoicing","customers"]'::jsonb, 'the fabric store did not change');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a0500000-0000-4000-8000-000000000005'), '["pos","orders","inventory","invoicing","customers"]'::jsonb, 'nor the women''s workshop');
SELECT is((SELECT count(*)::int FROM public.tenants t JOIN _before b ON b.id = t.id WHERE t.vertical <> 'mens_tailoring' AND t.enabled_modules IS DISTINCT FROM b.enabled_modules), 0,
  'no shop of another activity changed, in the whole table');
SELECT is((SELECT count(*)::int FROM public.tenants t WHERE t.vertical = 'mens_tailoring' AND NOT (jsonb_typeof(t.enabled_modules) = 'array' AND jsonb_array_length(t.enabled_modules) > 0)), 0,
  'no men''s shop is left on the defaults');
SELECT is((SELECT count(*)::int FROM public.pos_module_backup WHERE tenant_id IN ('a0500000-0000-4000-8000-000000000004', 'a0500000-0000-4000-8000-000000000005')), 0, 'nothing is saved for a shop that was not touched');
SELECT is((SELECT enabled_modules FROM public.pos_module_backup WHERE tenant_id = 'a0500000-0000-4000-8000-000000000003'), '[]'::jsonb, 'what a shop had is saved as it was');
SELECT is((SELECT count(*)::int FROM public.orders WHERE id::text LIKE 'e0500000-%'), 3, 'no order was deleted');

-- Run again: the first saved values stay.
SELECT lives_ok('SELECT public.app_pos_module_lock_apply()', 'the lock can run twice');
SELECT is((SELECT enabled_modules FROM public.pos_module_backup WHERE tenant_id = 'a0500000-0000-4000-8000-000000000002'), '["pos","orders","inventory","invoicing","customers"]'::jsonb,
  'and still remembers what the shop had before the first run');

-- The owner's option.
SELECT set_config('request.jwt.claims', '{"sub":"d0500000-0000-4000-8000-000000000006","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok('SELECT public.set_pos_module(true)', '42501', NULL, 'a cashier cannot turn the selling screen on');
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"d0500000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SELECT set_config('request.headers', '{"x-seen-acting-staff":"pm-cashier-token"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok('SELECT public.set_pos_module(true)', '42501', NULL, 'nor an employee who unlocked the owner''s device by PIN');
RESET ROLE;
SELECT set_config('request.headers', '', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$UPDATE public.tenants SET enabled_modules = '["pos","orders","inventory","invoicing","customers"]' WHERE id = 'a0500000-0000-4000-8000-000000000002'$$, '42501', NULL,
  'the owner cannot write the column directly either: the option is the only way');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.employee_activity_logs WHERE tenant_id = 'a0500000-0000-4000-8000-000000000002' AND action = 'pos_module_change'), 0, 'nothing was logged by the refused tries');

SET LOCAL ROLE authenticated;
SELECT is((public.set_pos_module(true))->>'changed', 'true', 'the owner turns the selling screen on');
RESET ROLE;
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a0500000-0000-4000-8000-000000000002'), '["pos","orders","inventory","invoicing","customers"]'::jsonb, 'the shop has it back, whole');
SELECT is((SELECT count(*)::int FROM public.employee_activity_logs WHERE tenant_id = 'a0500000-0000-4000-8000-000000000002' AND action = 'pos_module_change'), 1, 'the change is in the shop''s operations log');
SELECT is((SELECT staff_id FROM public.employee_activity_logs WHERE tenant_id = 'a0500000-0000-4000-8000-000000000002' AND action = 'pos_module_change'), 'c0500000-0000-4000-8000-000000000002'::uuid, 'under the owner''s name');
SELECT is((SELECT new_value->'enabled_modules' FROM public.employee_activity_logs WHERE tenant_id = 'a0500000-0000-4000-8000-000000000002' AND action = 'pos_module_change'),
  '["pos","orders","inventory","invoicing","customers"]'::jsonb, 'with what it became');
SELECT is((SELECT previous_value->'enabled_modules' FROM public.employee_activity_logs WHERE tenant_id = 'a0500000-0000-4000-8000-000000000002' AND action = 'pos_module_change'),
  '["orders","inventory","invoicing","customers"]'::jsonb, 'and what it was');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a0500000-0000-4000-8000-000000000003'), '["orders","inventory","invoicing","customers"]'::jsonb, 'another shop is not changed by it');

SET LOCAL ROLE authenticated;
SELECT is((public.set_pos_module(true))->>'changed', 'false', 'asked for what it already has: nothing changes');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.employee_activity_logs WHERE tenant_id = 'a0500000-0000-4000-8000-000000000002' AND action = 'pos_module_change'), 1, 'and nothing more is logged');

-- The owner under their own PIN on the device: allowed. Off again.
SELECT set_config('request.headers', '{"x-seen-acting-staff":"pm-owner-token"}', true);
SET LOCAL ROLE authenticated;
SELECT is((public.set_pos_module(false))->>'changed', 'true', 'the owner, under their own PIN, turns it off');
RESET ROLE;
SELECT set_config('request.headers', '', true);
SELECT is((SELECT enabled_modules FROM public.tenants WHERE id = 'a0500000-0000-4000-8000-000000000002'), '["orders","inventory","invoicing","customers"]'::jsonb, 'the selling screen is off, the rest stays');
SELECT is((SELECT count(*)::int FROM public.orders WHERE tenant_id = 'a0500000-0000-4000-8000-000000000002' AND kind = 'pos_sale'), 1, 'its old sale is still there');

-- A new shop: its modules follow its activity, at its first setup only.
-- (The fabric store is opened for sign-up here, whatever this database says of it today.)
UPDATE public.verticals SET readiness = 'ready' WHERE key = 'fabric_store';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0500000-0000-4000-8000-000000000007","email":"pm-new-mens@example.invalid","user_metadata":{"full_name":"New Mens"}}';
SELECT lives_ok($$SELECT public.complete_onboarding('{"shopName":"محل جديد رجالي","address":"x","city":"الرياض","taxStatus":"unregistered","taxNumber":"","vertical":"mens_tailoring"}'::jsonb)$$, 'a new men''s shop finishes its setup');
SET LOCAL request.jwt.claims = '{"sub":"d0500000-0000-4000-8000-000000000008","email":"pm-new-fabric@example.invalid","user_metadata":{"full_name":"New Fabric"}}';
SELECT lives_ok($$SELECT public.complete_onboarding('{"shopName":"محل جديد أقمشة","address":"x","city":"الرياض","taxStatus":"unregistered","taxNumber":"","vertical":"fabric_store"}'::jsonb)$$, 'and a new fabric store');
RESET ROLE;
SELECT is((SELECT enabled_modules FROM public.tenants WHERE owner_uid = 'd0500000-0000-4000-8000-000000000007'), '["orders","inventory","invoicing","customers"]'::jsonb, 'the new men''s shop starts without the selling screen');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE owner_uid = 'd0500000-0000-4000-8000-000000000008'), '["pos","orders","inventory","invoicing","customers"]'::jsonb, 'the new fabric store starts with it');

-- Its owner turns it on; the setup saved again does not take it away.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0500000-0000-4000-8000-000000000007","email":"pm-new-mens@example.invalid","user_metadata":{"full_name":"New Mens"}}';
SELECT is((public.set_pos_module(true))->>'changed', 'true', 'the new shop''s owner turns it on');
SELECT lives_ok($$SELECT public.complete_onboarding('{"shopName":"محل جديد رجالي","address":"x","city":"الرياض","taxStatus":"unregistered","taxNumber":"","vertical":"mens_tailoring"}'::jsonb)$$, 'the setup is saved again');
RESET ROLE;
SELECT is((SELECT enabled_modules FROM public.tenants WHERE owner_uid = 'd0500000-0000-4000-8000-000000000007'), '["pos","orders","inventory","invoicing","customers"]'::jsonb, 'the owner''s choice stays');

-- The way back: every shop exactly as it was, even the one its owner changed; a shop that began after the lock gets the screen.
SET LOCAL ROLE authenticated;
SELECT is((public.set_pos_module(false))->>'changed', 'true', 'the new shop turns it off again');
RESET ROLE;
SELECT lives_ok('SELECT public.app_pos_module_lock_revert()', 'the way back runs');
SELECT is((SELECT count(*)::int FROM public.tenants t JOIN _before b ON b.id = t.id WHERE t.enabled_modules IS DISTINCT FROM b.enabled_modules), 0,
  'every shop that was there before the lock has exactly what it had');
SELECT is((SELECT enabled_modules FROM public.tenants WHERE owner_uid = 'd0500000-0000-4000-8000-000000000007') @> '["pos"]'::jsonb
      AND (SELECT count(*) FROM public.pos_module_backup) = 0, true,
  'a men''s shop that began after the lock gets the selling screen, and nothing saved is left');

-- The lock hides a screen; it does not stop a sale saved on a device from syncing.
SELECT is((SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname IN ('create_pos_sale', 'record_order_payment', 'open_shift', 'close_shift', 'process_sales_return', 'create_tailoring_order')
              AND p.prosrc LIKE '%enabled_modules%'), 0,
  'the selling and money functions do not look at the module');

SELECT * FROM finish();
ROLLBACK;
