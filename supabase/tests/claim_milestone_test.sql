-- seen-first-time-celebrations-task.md, phase 1: «مبروك» once per shop.
--   * tenant_milestones: the shop's staff read their own shop's rows; nobody writes them directly.
--   * claim_milestone(p_key): true the first time a milestone that really happened is claimed, false
--     after that; an unknown key and a milestone that has not happened are refused.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/claim_milestone_test.sql
BEGIN;
SELECT plan(24);

-- A: a new shop (owner + cashier). B: another shop.
SET session_replication_role = replica;
INSERT INTO public.users (id, email, display_name, phone) VALUES
  ('d7710000-0000-4000-8000-000000000001', 'cm-a@example.invalid', 'مالك أ', ''),
  ('d7710000-0000-4000-8000-000000000002', 'cm-c@example.invalid', 'كاشير أ', ''),
  ('d7710000-0000-4000-8000-000000000003', 'cm-b@example.invalid', 'مالك ب', '');
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, plan_id, inventory_strategy) VALUES
  ('a7710000-0000-4000-8000-000000000001', 'محل أ', 'cm-a@example.invalid', 'd7710000-0000-4000-8000-000000000001', '', 'active', true, 'mens_tailoring', 'free', 'centralized'),
  ('a7710000-0000-4000-8000-000000000002', 'محل ب', 'cm-b@example.invalid', 'd7710000-0000-4000-8000-000000000003', '', 'active', true, 'mens_tailoring', 'free', 'centralized');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'a7710000-0000-4000-8000-000000000001', 'Main', '', true),
  ('b7710000-0000-4000-8000-000000000002', 'a7710000-0000-4000-8000-000000000002', 'Main', '', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('c7710000-0000-4000-8000-000000000001', 'a7710000-0000-4000-8000-000000000001', 'd7710000-0000-4000-8000-000000000001', 'مالك أ', 'cm-a@example.invalid', 'owner', 'active', 'b7710000-0000-4000-8000-000000000001'),
  ('c7710000-0000-4000-8000-000000000003', 'a7710000-0000-4000-8000-000000000002', 'd7710000-0000-4000-8000-000000000003', 'مالك ب', 'cm-b@example.invalid', 'owner', 'active', 'b7710000-0000-4000-8000-000000000002');
INSERT INTO public.tailor_requests (name, phone, email, uid, tenant_id, status, onboarding_step) VALUES
  ('مالك أ', '', 'cm-a@example.invalid', 'd7710000-0000-4000-8000-000000000001', 'a7710000-0000-4000-8000-000000000001', 'approved', 1);
SET session_replication_role = DEFAULT;

SELECT has_table('public', 'tenant_milestones', 'tenant_milestones exists');
SELECT ok(NOT has_function_privilege('anon', 'public.claim_milestone(text)', 'execute'), 'claim_milestone: not for visitors');
SELECT ok(has_function_privilege('authenticated', 'public.claim_milestone(text)', 'execute'), 'claim_milestone: for a signed-in member');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7710000-0000-4000-8000-000000000001","email":"cm-a@example.invalid"}';
SELECT throws_ok($$ SELECT public.claim_milestone('no_such_key') $$, '22023', NULL, 'an unknown milestone is refused');
SELECT is(public.claim_milestone('first_customer'), false, 'no customer yet: nothing to celebrate');
SELECT is(public.claim_milestone('first_order'), false, 'no order yet: nothing to celebrate');
SELECT is(public.claim_milestone('setup_done'), false, 'the setup is unfinished: nothing to celebrate');
SELECT throws_ok($$ INSERT INTO public.tenant_milestones (tenant_id, key) VALUES ('a7710000-0000-4000-8000-000000000001', 'first_customer') $$,
  '42501', NULL, 'nobody writes a milestone directly');
RESET ROLE;

-- The shop's first customer, fabric, order (test data counts), payment, delivery, sale, employee; setup done.
SET session_replication_role = replica;
INSERT INTO public.customers (tenant_id, name, phone) VALUES ('a7710000-0000-4000-8000-000000000001', 'عميل', '0500000001');
INSERT INTO public.inventory_items (tenant_id, name, category, unit, conversion_rate, sku) VALUES
  ('a7710000-0000-4000-8000-000000000001', 'خيط', 'thread', 'piece', 1, 'cm-t1');
INSERT INTO public.orders (tenant_id, customer_name, order_number, delivery_date, status, total_amount, kind, is_test) VALUES
  ('a7710000-0000-4000-8000-000000000001', 'عميل', 1, now(), 'cutting', 100, 'tailoring', true);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d7710000-0000-4000-8000-000000000001","email":"cm-a@example.invalid"}';
SELECT is(public.claim_milestone('first_customer'), true, 'the first customer: celebrated');
SELECT is(public.claim_milestone('first_customer'), false, 'the second time: not again');
SELECT is(public.claim_milestone('first_fabric'), false, 'thread is not fabric');
SELECT is(public.claim_milestone('first_order'), true, 'the first order (a test one counts)');
SELECT is(public.claim_milestone('orders_10'), false, 'one order is not ten');
SELECT is(public.claim_milestone('first_delivery'), false, 'nothing delivered yet');
SELECT is(public.claim_milestone('first_sale'), false, 'no sale from the cashier yet');
SELECT is(public.claim_milestone('first_employee'), false, 'the owner alone is no employee');
SELECT is((SELECT count(*) FROM public.tenant_milestones)::int, 2, 'the shop reads its own milestones');
RESET ROLE;

SET session_replication_role = replica;
INSERT INTO public.inventory_items (tenant_id, name, category, unit, conversion_rate, sku) VALUES
  ('a7710000-0000-4000-8000-000000000001', 'قماش', 'fabric', 'meter', 1, 'cm-f1');
INSERT INTO public.orders (tenant_id, customer_name, order_number, delivery_date, status, total_amount, kind)
  SELECT 'a7710000-0000-4000-8000-000000000001', 'عميل', n, now(), 'delivered', 100, 'tailoring' FROM generate_series(2, 10) n;
INSERT INTO public.payments (tenant_id, amount, method) VALUES ('a7710000-0000-4000-8000-000000000001', 50, 'cash');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('c7710000-0000-4000-8000-000000000002', 'a7710000-0000-4000-8000-000000000001', 'd7710000-0000-4000-8000-000000000002', 'كاشير أ', 'cm-c@example.invalid', 'cashier', 'active', 'b7710000-0000-4000-8000-000000000001');
UPDATE public.tailor_requests SET onboarding_step = 4 WHERE uid = 'd7710000-0000-4000-8000-000000000001';
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
-- Another member of the same shop: the shop's milestones, not the device's or the person's.
SET LOCAL request.jwt.claims = '{"sub":"d7710000-0000-4000-8000-000000000002","email":"cm-c@example.invalid"}';
SELECT is(public.claim_milestone('first_order'), false, 'another member: the first order is not celebrated twice');
SELECT is(public.claim_milestone('first_fabric'), true, 'the first fabric');
SELECT is(public.claim_milestone('orders_10'), true, 'the tenth order');
SELECT is(public.claim_milestone('first_payment') AND public.claim_milestone('first_delivery')
          AND public.claim_milestone('first_employee') AND public.claim_milestone('setup_done'), true,
  'the first payment, delivery, employee, and the setup done');
SELECT is((SELECT achieved_by FROM public.tenant_milestones WHERE key = 'first_fabric'),
  'c7710000-0000-4000-8000-000000000002'::uuid, 'who reached it is kept');

-- Shop B sees none of A's milestones and claims nothing on A's facts.
SET LOCAL request.jwt.claims = '{"sub":"d7710000-0000-4000-8000-000000000003","email":"cm-b@example.invalid"}';
SELECT is((SELECT count(*) FROM public.tenant_milestones)::int, 0, 'another shop reads none of them');
SELECT is(public.claim_milestone('first_order'), false, 'another shop: its own facts only');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
