-- seen-reports-by-role-study.md, phase 2 (ف3, question 11's default): a
-- branch manager reads their own branch only -- its orders, payments,
-- shifts, returns and invoices -- whether from a screen, a link or a direct
-- request. The lock holds only where the shop has two branches or more (a
-- one-branch shop has nothing to hide, and its rows often carry no branch).
-- A branch manager with no branch assigned reads the whole shop, as before.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/branch_manager_scope_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(27);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test) VALUES
  ('a2000000-0000-4000-8000-0000000000b1', 'Two Branches', 'bm-two@example.invalid', '0500000b01', 'active', true),
  ('a2000000-0000-4000-8000-0000000000b2', 'One Branch',   'bm-one@example.invalid', '0500000b02', 'active', true);
INSERT INTO public.branches (id, tenant_id, name, location) VALUES
  ('b2000000-0000-4000-8000-00000000000a', 'a2000000-0000-4000-8000-0000000000b1', 'الفرع أ', 'أ'),
  ('b2000000-0000-4000-8000-00000000000b', 'a2000000-0000-4000-8000-0000000000b1', 'الفرع ب', 'ب'),
  ('b2000000-0000-4000-8000-00000000000c', 'a2000000-0000-4000-8000-0000000000b2', 'الوحيد', 'ج');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  ('c2000000-0000-4000-8000-0000000000b1', 'a2000000-0000-4000-8000-0000000000b1', 'd2000000-0000-4000-8000-0000000000b1', 'Owner',     'bm-own@example.invalid', 'owner',          'active', NULL),
  ('c2000000-0000-4000-8000-0000000000b2', 'a2000000-0000-4000-8000-0000000000b1', 'd2000000-0000-4000-8000-0000000000b2', 'Manager A', 'bm-a@example.invalid',   'branch_manager', 'active', 'b2000000-0000-4000-8000-00000000000a'),
  ('c2000000-0000-4000-8000-0000000000b3', 'a2000000-0000-4000-8000-0000000000b1', 'd2000000-0000-4000-8000-0000000000b3', 'No branch', 'bm-nob@example.invalid', 'branch_manager', 'active', NULL),
  ('c2000000-0000-4000-8000-0000000000b4', 'a2000000-0000-4000-8000-0000000000b2', 'd2000000-0000-4000-8000-0000000000b4', 'Manager C', 'bm-c@example.invalid',   'branch_manager', 'active', 'b2000000-0000-4000-8000-00000000000c'),
  ('c2000000-0000-4000-8000-0000000000b5', 'a2000000-0000-4000-8000-0000000000b1', 'd2000000-0000-4000-8000-0000000000b5', 'Manager',   'bm-man@example.invalid', 'manager',        'active', 'b2000000-0000-4000-8000-00000000000a');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e2000000-0000-4000-8000-0000000000b1', 'a2000000-0000-4000-8000-0000000000b1', 'عميل', '0500000b11'),
  ('e2000000-0000-4000-8000-0000000000b2', 'a2000000-0000-4000-8000-0000000000b2', 'عميل', '0500000b12');
INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time) VALUES
  ('f2000000-0000-4000-8000-00000000000a', 'a2000000-0000-4000-8000-0000000000b1', 'b2000000-0000-4000-8000-00000000000a', 'c2000000-0000-4000-8000-0000000000b2', 'A', 100, 'open', now()),
  ('f2000000-0000-4000-8000-00000000000b', 'a2000000-0000-4000-8000-0000000000b1', 'b2000000-0000-4000-8000-00000000000b', 'c2000000-0000-4000-8000-0000000000b1', 'B', 500, 'open', now());
INSERT INTO public.orders (id, tenant_id, branch_id, shift_id, customer_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, kind) VALUES
  ('92000000-0000-4000-8000-00000000000a', 'a2000000-0000-4000-8000-0000000000b1', 'b2000000-0000-4000-8000-00000000000a', 'f2000000-0000-4000-8000-00000000000a', 'e2000000-0000-4000-8000-0000000000b1', 'عميل', 1, now(), 100, 100, 'sewing', 'tailoring'),
  ('92000000-0000-4000-8000-00000000000b', 'a2000000-0000-4000-8000-0000000000b1', 'b2000000-0000-4000-8000-00000000000b', 'f2000000-0000-4000-8000-00000000000b', 'e2000000-0000-4000-8000-0000000000b1', 'عميل', 2, now(), 700, 700, 'sewing', 'tailoring'),
  ('92000000-0000-4000-8000-00000000000e', 'a2000000-0000-4000-8000-0000000000b1', NULL,                                   NULL,                                   'e2000000-0000-4000-8000-0000000000b1', 'عميل', 3, now(),  50,   0, 'sewing', 'tailoring'),
  ('92000000-0000-4000-8000-00000000000c', 'a2000000-0000-4000-8000-0000000000b2', NULL,                                   NULL,                                   'e2000000-0000-4000-8000-0000000000b2', 'عميل', 1, now(),  80,   0, 'sewing', 'tailoring');
INSERT INTO public.order_items (tenant_id, order_id, type, quantity, price) VALUES
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000a', 'custom', 1, 100),
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000b', 'custom', 1, 700);
INSERT INTO public.order_history (tenant_id, order_id, status) VALUES
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000a', 'sewing'),
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000b', 'sewing');
INSERT INTO public.payments (tenant_id, order_id, shift_id, amount, method) VALUES
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000a', 'f2000000-0000-4000-8000-00000000000a', 100, 'cash'),
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000b', 'f2000000-0000-4000-8000-00000000000b', 700, 'cash'),
  ('a2000000-0000-4000-8000-0000000000b1', NULL,                                   'f2000000-0000-4000-8000-00000000000b',  30, 'cash');
INSERT INTO public.shift_entries (tenant_id, shift_id, entry_type, amount, reason) VALUES
  ('a2000000-0000-4000-8000-0000000000b1', 'f2000000-0000-4000-8000-00000000000a', 'deposit', 10, 'أ'),
  ('a2000000-0000-4000-8000-0000000000b1', 'f2000000-0000-4000-8000-00000000000b', 'deposit', 20, 'ب');
INSERT INTO public.tax_invoices (tenant_id, order_id, invoice_number, subtotal, total_amount) VALUES
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000a', 'BM-A', 87, 100),
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000b', 'BM-B', 609, 700);
INSERT INTO public.sales_returns (tenant_id, invoice_id, order_id, shift_id, return_number) VALUES
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000a', '92000000-0000-4000-8000-00000000000a', 'f2000000-0000-4000-8000-00000000000a', 'R-A'),
  ('a2000000-0000-4000-8000-0000000000b1', '92000000-0000-4000-8000-00000000000b', '92000000-0000-4000-8000-00000000000b', 'f2000000-0000-4000-8000-00000000000b', 'R-B');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;

-- The owner: the whole shop.
SET LOCAL request.jwt.claims = '{"sub":"d2000000-0000-4000-8000-0000000000b1"}';
SELECT is(public.app_current_branch_scope(), NULL::uuid, 'the owner is locked to no branch');
SELECT is((SELECT count(*) FROM public.orders WHERE tenant_id = 'a2000000-0000-4000-8000-0000000000b1'), 3::bigint, 'the owner reads every order');

-- A shop manager (not a branch manager): the whole shop, whatever their branch.
SET LOCAL request.jwt.claims = '{"sub":"d2000000-0000-4000-8000-0000000000b5"}';
SELECT is((SELECT count(*) FROM public.orders WHERE tenant_id = 'a2000000-0000-4000-8000-0000000000b1'), 3::bigint, 'the shop manager reads every order');

-- The branch manager of branch A.
SET LOCAL request.jwt.claims = '{"sub":"d2000000-0000-4000-8000-0000000000b2"}';
SELECT is(public.app_current_branch_scope(), 'b2000000-0000-4000-8000-00000000000a'::uuid, 'the branch manager is locked to their branch');
SELECT is((SELECT array_agg(order_number ORDER BY order_number) FROM public.orders), ARRAY[1]::bigint[], 'their orders: branch A''s only, not B''s nor one with no branch');
SELECT is((SELECT count(*) FROM public.orders WHERE id = '92000000-0000-4000-8000-00000000000b'), 0::bigint, 'B''s order is not there even when asked for by its id');
SELECT is((SELECT sum(amount) FROM public.payments), 100::numeric, 'their payments: A''s, not B''s nor B''s shift''s');
SELECT is((SELECT count(*) FROM public.shifts), 1::bigint, 'their shifts: A''s');
SELECT is((SELECT sum(amount) FROM public.shift_entries), 10::numeric, 'their cash movements: A''s shift''s');
SELECT is((SELECT sum(price) FROM public.order_items), 100::numeric, 'their order lines: A''s');
SELECT is((SELECT count(*) FROM public.order_history), 1::bigint, 'their order history: A''s');
SELECT is((SELECT array_agg(invoice_number) FROM public.tax_invoices), ARRAY['BM-A'], 'their tax invoices: A''s');
SELECT is((SELECT array_agg(return_number) FROM public.sales_returns), ARRAY['R-A'], 'their returns: A''s');
SELECT is((SELECT count(*) FROM public.get_shift_cash_balance('f2000000-0000-4000-8000-00000000000b')), 0::bigint, 'B''s shift balance: nothing');
SELECT is(public.order_delivery_remaining('92000000-0000-4000-8000-00000000000b'), '[]'::jsonb, 'B''s order''s remaining deliveries: nothing');
SELECT is((public.get_tenant_financial_summary('a2000000-0000-4000-8000-0000000000b1', current_date - 1, current_date + 1, 'b2000000-0000-4000-8000-00000000000b') ->> 'order_count')::int, 1,
  'the financial summary asked for branch B answers for A');

-- A branch manager with no branch: the whole shop, as before.
SET LOCAL request.jwt.claims = '{"sub":"d2000000-0000-4000-8000-0000000000b3"}';
SELECT is((SELECT count(*) FROM public.orders WHERE tenant_id = 'a2000000-0000-4000-8000-0000000000b1'), 3::bigint, 'a branch manager with no branch reads the whole shop');

-- A one-branch shop: no lock, the order with no branch is theirs.
SET LOCAL request.jwt.claims = '{"sub":"d2000000-0000-4000-8000-0000000000b4"}';
SELECT is((SELECT count(*) FROM public.orders WHERE tenant_id = 'a2000000-0000-4000-8000-0000000000b2'), 1::bigint, 'in a one-branch shop the branch manager reads it all');
RESET ROLE;

-- The assistant reads with the server's key (no policies): the server passes
-- the branch manager's branch, and these functions keep to it.
SET LOCAL ROLE service_role;
SELECT is((public.assistant_get_sales_summary('a2000000-0000-4000-8000-0000000000b1', current_date - 1, current_date + 1, 'b2000000-0000-4000-8000-00000000000a') ->> 'invoiceCount')::int, 1,
  'the assistant''s sales summary for branch A: A''s order');
SELECT is((public.assistant_get_sales_summary('a2000000-0000-4000-8000-0000000000b1', current_date - 1, current_date + 1) ->> 'invoiceCount')::int, 3,
  'and with no branch, the whole shop');
SELECT is((public.assistant_get_revenue_report('a2000000-0000-4000-8000-0000000000b1', current_date - 1, current_date + 1, 'b2000000-0000-4000-8000-00000000000a') ->> 'totalSales')::numeric, 100::numeric,
  'its revenue report for branch A');
SELECT is((public.assistant_get_daily_closing('a2000000-0000-4000-8000-0000000000b1', current_date, 'b2000000-0000-4000-8000-00000000000a') ->> 'totalSales')::numeric, 100::numeric,
  'its daily closing for branch A');
SELECT is((public.assistant_get_top_selling_items('a2000000-0000-4000-8000-0000000000b1', current_date - 1, current_date + 1, 10, 'b2000000-0000-4000-8000-00000000000a') -> 0 ->> 'total_revenue')::numeric, 100::numeric,
  'its best sellers for branch A');
-- The same rule for the server, which knows the employee and not a session.
SELECT is(public.app_branch_scope_of('c2000000-0000-4000-8000-0000000000b2'), 'b2000000-0000-4000-8000-00000000000a'::uuid, 'the server finds the branch manager''s lock');
SELECT is(public.app_branch_scope_of('c2000000-0000-4000-8000-0000000000b4'), NULL::uuid, 'and none in a one-branch shop');
RESET ROLE;
SELECT ok(NOT has_function_privilege('authenticated', 'public.app_branch_scope_of(uuid)', 'EXECUTE'), 'the browser cannot ask for another employee''s lock');
SELECT ok(NOT has_function_privilege('authenticated', 'public.assistant_get_sales_summary(uuid,date,date,uuid)', 'EXECUTE'),
  'the assistant''s functions stay closed to the browser');

SELECT * FROM finish();
ROLLBACK;
