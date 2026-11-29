-- seen-open-verticals-task.md, wave 3 (item 1) and shared item 7: the
-- organisation customer -- a contact person, delivery addresses, payment
-- terms (deposit %, days to pay the rest) -- and the overdue list: an order's
-- balance falls due that many days after its delivery date.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/org_customers_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(6);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ae100000-0000-4000-8000-000000000001', 'Uniform Shop', 'org-shop@example.invalid', '0500014001', 'active', true, 'specialty_clothing'),
  ('ae100000-0000-4000-8000-000000000002', 'Other Shop', 'org-other@example.invalid', '0500014002', 'active', true, 'specialty_clothing');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('be100000-0000-4000-8000-000000000001', 'ae100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('ce100000-0000-4000-8000-000000000001', 'ae100000-0000-4000-8000-000000000001', 'de100000-0000-4000-8000-000000000001', 'Owner', 'org-own@example.invalid', 'owner', NULL, 'active', 'be100000-0000-4000-8000-000000000001'),
  ('ce100000-0000-4000-8000-000000000002', 'ae100000-0000-4000-8000-000000000002', 'de100000-0000-4000-8000-000000000002', 'Other', 'org-oth@example.invalid', 'owner', NULL, 'active', 'be100000-0000-4000-8000-000000000001');
INSERT INTO public.customers (id, tenant_id, name, phone, company_name, contact_name, contact_phone, delivery_addresses, payment_deposit_percent, payment_due_days) VALUES
  ('ee100000-0000-4000-8000-000000000001', 'ae100000-0000-4000-8000-000000000001', 'مدرسة النور', '0500014003', 'مدرسة النور الأهلية', 'أ. سارة', '0500014004',
   ARRAY['المبنى الرئيسي — حي الروضة', 'فرع البنات — حي النزهة'], 50, 30),
  ('ee100000-0000-4000-8000-000000000002', 'ae100000-0000-4000-8000-000000000001', 'عميل نقدي', '0500014005', NULL, NULL, NULL, '{}', 0, 0);
INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, branch_id) VALUES
  -- delivered 40 days ago, 30 days to pay: 10 days late
  ('9e100000-0000-4000-8000-000000000001', 'ae100000-0000-4000-8000-000000000001', 'ee100000-0000-4000-8000-000000000001', 'مدرسة النور', 1, now() - interval '40 days', 6000, 3000, 'delivered', 'delivered', 'tailoring', 'be100000-0000-4000-8000-000000000001'),
  -- delivered 10 days ago: not due yet
  ('9e100000-0000-4000-8000-000000000002', 'ae100000-0000-4000-8000-000000000001', 'ee100000-0000-4000-8000-000000000001', 'مدرسة النور', 2, now() - interval '10 days', 2000, 1000, 'delivered', 'delivered', 'tailoring', 'be100000-0000-4000-8000-000000000001'),
  -- paid in full: never late
  ('9e100000-0000-4000-8000-000000000003', 'ae100000-0000-4000-8000-000000000001', 'ee100000-0000-4000-8000-000000000001', 'مدرسة النور', 3, now() - interval '90 days', 500, 500, 'delivered', 'delivered', 'tailoring', 'be100000-0000-4000-8000-000000000001'),
  -- a cash customer with no terms, delivered 5 days ago with a balance: late from delivery
  ('9e100000-0000-4000-8000-000000000004', 'ae100000-0000-4000-8000-000000000001', 'ee100000-0000-4000-8000-000000000002', 'عميل نقدي', 4, now() - interval '5 days', 300, 100, 'delivered', 'delivered', 'tailoring', 'be100000-0000-4000-8000-000000000001');
SET session_replication_role = DEFAULT;

SELECT throws_ok($$ UPDATE public.customers SET payment_due_days = 400 WHERE id = 'ee100000-0000-4000-8000-000000000001' $$, '23514', NULL, 'due within a year');
SELECT throws_ok($$ UPDATE public.customers SET delivery_addresses = ARRAY['1','2','3','4','5','6'] WHERE id = 'ee100000-0000-4000-8000-000000000001' $$, '23514', NULL, 'five addresses at most');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"de100000-0000-4000-8000-000000000001"}';
SELECT is((SELECT string_agg(order_number::text || ':' || days_late::text, ',' ORDER BY order_number) FROM public.list_overdue_orders()),
  '1:10,4:5', 'late: the school''s order 10 days past its 30, the cash customer''s 5 days past delivery');
SELECT is((SELECT remaining FROM public.list_overdue_orders() WHERE order_number = 1), 3000::numeric, 'with what is left to pay');
SELECT is((SELECT due_date FROM public.list_overdue_orders() WHERE order_number = 1), (now() - interval '10 days')::date, 'and when it fell due');
SET LOCAL request.jwt.claims = '{"sub":"de100000-0000-4000-8000-000000000002"}';
SELECT is((SELECT count(*) FROM public.list_overdue_orders()), 0::bigint, 'another shop sees none of them');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
