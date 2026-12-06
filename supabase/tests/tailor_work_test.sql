-- seen-reports-by-role-study.md, phase 4 (ف6, ف7; questions 1 and 5):
--  * «يقص» on a member of staff (staff.can_cut): set by the owner or admin,
--    never by the employee on their own row;
--  * «رجع للتعديل»: a delivered order brought back is recorded against its
--    tailor (order_alterations), by the counter -- the cashier, a manager,
--    the owner -- not by a tailor and not by a direct write; the tailor
--    marks it done. The order's status and money do not change.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/tailor_work_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(14);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test) VALUES
  ('a4000000-0000-4000-8000-0000000000a1', 'Tailor Work', 'tw-own@example.invalid', '0500000c01', 'active', true),
  ('a4000000-0000-4000-8000-0000000000a2', 'Other Shop',  'tw-oth@example.invalid', '0500000c02', 'active', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('c4000000-0000-4000-8000-0000000000a1', 'a4000000-0000-4000-8000-0000000000a1', 'd4000000-0000-4000-8000-0000000000a1', 'Owner',    'tw-o@example.invalid', 'owner',             'active'),
  ('c4000000-0000-4000-8000-0000000000a2', 'a4000000-0000-4000-8000-0000000000a1', 'd4000000-0000-4000-8000-0000000000a2', 'Cashier',  'tw-c@example.invalid', 'cashier',           'active'),
  ('c4000000-0000-4000-8000-0000000000a3', 'a4000000-0000-4000-8000-0000000000a1', 'd4000000-0000-4000-8000-0000000000a3', 'Tailor A', 'tw-a@example.invalid', 'tailor',            'active'),
  ('c4000000-0000-4000-8000-0000000000a4', 'a4000000-0000-4000-8000-0000000000a1', 'd4000000-0000-4000-8000-0000000000a4', 'Tailor B', 'tw-b@example.invalid', 'tailor',            'active'),
  ('c4000000-0000-4000-8000-0000000000a5', 'a4000000-0000-4000-8000-0000000000a1', 'd4000000-0000-4000-8000-0000000000a5', 'Keeper',   'tw-k@example.invalid', 'warehouse_manager', 'active'),
  ('c4000000-0000-4000-8000-0000000000a6', 'a4000000-0000-4000-8000-0000000000a2', 'd4000000-0000-4000-8000-0000000000a6', 'Other',    'tw-x@example.invalid', 'owner',             'active');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e4000000-0000-4000-8000-0000000000a1', 'a4000000-0000-4000-8000-0000000000a1', 'عميل', '0500000c11');
INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, kind, assigned_tailor_id) VALUES
  ('94000000-0000-4000-8000-0000000000d1', 'a4000000-0000-4000-8000-0000000000a1', 'e4000000-0000-4000-8000-0000000000a1', 'عميل', 1, now(), 100, 100, 'delivered', 'tailoring', 'c4000000-0000-4000-8000-0000000000a3'),
  ('94000000-0000-4000-8000-0000000000d2', 'a4000000-0000-4000-8000-0000000000a1', 'e4000000-0000-4000-8000-0000000000a1', 'عميل', 2, now(),  80,   0, 'sewing',    'tailoring', 'c4000000-0000-4000-8000-0000000000a3');
SET session_replication_role = DEFAULT;

SELECT is((SELECT can_cut FROM public.staff WHERE id = 'c4000000-0000-4000-8000-0000000000a3'), false, '«يقص» is off by default');

SET LOCAL ROLE authenticated;

-- «يقص»: not on your own row, unless you are the owner.
SET LOCAL request.jwt.claims = '{"sub":"d4000000-0000-4000-8000-0000000000a3"}';
SELECT throws_ok($$UPDATE public.staff SET can_cut = true WHERE id = 'c4000000-0000-4000-8000-0000000000a3'$$, '42501', NULL,
  'a tailor cannot switch «يقص» on for themselves');
SET LOCAL request.jwt.claims = '{"sub":"d4000000-0000-4000-8000-0000000000a1"}';
UPDATE public.staff SET can_cut = true WHERE id = 'c4000000-0000-4000-8000-0000000000a4';
SELECT is((SELECT can_cut FROM public.staff WHERE id = 'c4000000-0000-4000-8000-0000000000a4'), true, 'the owner switches «يقص» on for a tailor');

-- «رجع للتعديل» from the counter.
SET LOCAL request.jwt.claims = '{"sub":"d4000000-0000-4000-8000-0000000000a2"}';
SELECT lives_ok($$SELECT public.record_order_alteration('94000000-0000-4000-8000-0000000000d1', 'الكم طويل')$$,
  'the cashier records a delivered order brought back');
SELECT is((SELECT tailor_id FROM public.order_alterations WHERE order_id = '94000000-0000-4000-8000-0000000000d1'), 'c4000000-0000-4000-8000-0000000000a3'::uuid,
  'it counts against the order''s tailor');
SELECT is((SELECT created_by FROM public.order_alterations WHERE order_id = '94000000-0000-4000-8000-0000000000d1'), 'c4000000-0000-4000-8000-0000000000a2'::uuid,
  'with who recorded it');
SELECT is((SELECT status::text FROM public.orders WHERE id = '94000000-0000-4000-8000-0000000000d1'), 'delivered',
  'the order itself stays delivered');
SELECT throws_ok($$SELECT public.record_order_alteration('94000000-0000-4000-8000-0000000000d2', 'x')$$, '22023', NULL,
  'an order not yet delivered is not an alteration');
SELECT throws_ok($$INSERT INTO public.order_alterations (tenant_id, order_id, reason) VALUES ('a4000000-0000-4000-8000-0000000000a1', '94000000-0000-4000-8000-0000000000d2', 'x')$$, '42501', NULL,
  'no direct write -- only through the function');

SET LOCAL request.jwt.claims = '{"sub":"d4000000-0000-4000-8000-0000000000a4"}';
SELECT throws_ok($$SELECT public.record_order_alteration('94000000-0000-4000-8000-0000000000d1', 'x')$$, '42501', NULL,
  'a tailor does not record alterations against a tailor');
SET LOCAL request.jwt.claims = '{"sub":"d4000000-0000-4000-8000-0000000000a5"}';
SELECT throws_ok($$SELECT public.record_order_alteration('94000000-0000-4000-8000-0000000000d1', 'x')$$, '42501', NULL,
  'the warehouse keeper (no orders.update_status) cannot');

-- The tailor marks it done.
SET LOCAL request.jwt.claims = '{"sub":"d4000000-0000-4000-8000-0000000000a3"}';
SELECT public.finish_order_alteration((SELECT id FROM public.order_alterations WHERE order_id = '94000000-0000-4000-8000-0000000000d1'));
SELECT isnt((SELECT done_at FROM public.order_alterations WHERE order_id = '94000000-0000-4000-8000-0000000000d1'), NULL::timestamptz,
  'the order''s tailor marks the alteration done');

-- Another shop sees none of it.
SET LOCAL request.jwt.claims = '{"sub":"d4000000-0000-4000-8000-0000000000a6"}';
SELECT is((SELECT count(*) FROM public.order_alterations), 0::bigint, 'another shop reads no alteration');

RESET ROLE;
SELECT ok(NOT has_function_privilege('anon', 'public.record_order_alteration(uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.finish_order_alteration(uuid)', 'EXECUTE'), 'anon executes neither function');

SELECT * FROM finish();
ROLLBACK;
