-- seen-order-speed-number-fields-task.md, phase 1 (20270303000000_order_customer_pick.sql):
-- order_customer_pick() gives «طلب جديد» its customers in one read, in the order the page made of
-- four (customerPickList.ts, orderForPick): the last dealings first, then those with no order,
-- the newest first. A cancelled order is not a dealing. A search by name, company or mobile.
-- SECURITY INVOKER: a shop's staff sees its own customers only.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/order_customer_pick_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(14);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('a8a00000-0000-4000-8000-0000000000a1', 'ocp-cashier-a@example.invalid'),
  ('a8a00000-0000-4000-8000-0000000000b1', 'ocp-cashier-b@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('a8a00000-0000-4000-8000-0000000000a1', 'ocp-cashier-a@example.invalid'),
  ('a8a00000-0000-4000-8000-0000000000b1', 'ocp-cashier-b@example.invalid');
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a8b00000-0000-4000-8000-00000000000a', 'محل القائمة أ', 'ocp-a@example.invalid', '0500018101', 'active', true, 'mens_tailoring'),
  ('a8b00000-0000-4000-8000-00000000000b', 'محل القائمة ب', 'ocp-b@example.invalid', '0500018102', 'active', true, 'mens_tailoring');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('a8c00000-0000-4000-8000-0000000000a1', 'a8b00000-0000-4000-8000-00000000000a', 'a8a00000-0000-4000-8000-0000000000a1', 'كاشير أ', 'ocp-cashier-a@example.invalid', 'cashier', 'active'),
  ('a8c00000-0000-4000-8000-0000000000b1', 'a8b00000-0000-4000-8000-00000000000b', 'a8a00000-0000-4000-8000-0000000000b1', 'كاشير ب', 'ocp-cashier-b@example.invalid', 'cashier', 'active');
INSERT INTO public.customers (id, tenant_id, name, phone, company_name, created_at) VALUES
  ('a8d00000-0000-4000-8000-000000000001', 'a8b00000-0000-4000-8000-00000000000a', 'سعد القائمة', '0551110001', NULL, now() - interval '10 days'),
  ('a8d00000-0000-4000-8000-000000000002', 'a8b00000-0000-4000-8000-00000000000a', 'فهد القائمة', '0551110002', NULL, now() - interval '5 days'),
  ('a8d00000-0000-4000-8000-000000000003', 'a8b00000-0000-4000-8000-00000000000a', 'ناصر القائمة', '0551110003', 'مؤسسة النخيل للقائمة', now() - interval '1 day'),
  ('a8d00000-0000-4000-8000-000000000004', 'a8b00000-0000-4000-8000-00000000000a', 'خالد القائمة', '0551110004', NULL, now() - interval '30 days'),
  ('a8d00000-0000-4000-8000-000000000005', 'a8b00000-0000-4000-8000-00000000000a', 'تركي القائمة', '0551110005', NULL, now() - interval '1 hour'),
  ('a8d00000-0000-4000-8000-000000000009', 'a8b00000-0000-4000-8000-00000000000b', 'سعد القائمة ب', '0551110009', NULL, now() - interval '2 days');
-- سعد: an order 2 days ago. خالد: 20 days ago. فهد: only a cancelled one (yesterday). The other shop's سعد: today.
INSERT INTO public.orders (tenant_id, customer_id, customer_name, order_number, delivery_date, status, total_amount, created_at) VALUES
  ('a8b00000-0000-4000-8000-00000000000a', 'a8d00000-0000-4000-8000-000000000001', 'سعد القائمة', 1, now(), 'sewing', 100, now() - interval '2 days'),
  ('a8b00000-0000-4000-8000-00000000000a', 'a8d00000-0000-4000-8000-000000000004', 'خالد القائمة', 2, now(), 'delivered', 100, now() - interval '20 days'),
  ('a8b00000-0000-4000-8000-00000000000a', 'a8d00000-0000-4000-8000-000000000002', 'فهد القائمة', 3, now(), 'cancelled', 100, now() - interval '1 day'),
  ('a8b00000-0000-4000-8000-00000000000b', 'a8d00000-0000-4000-8000-000000000009', 'سعد القائمة ب', 1, now(), 'sewing', 100, now());
SET session_replication_role = DEFAULT;

SELECT is((SELECT prosecdef FROM pg_proc WHERE oid = 'public.order_customer_pick(text,text,integer)'::regprocedure), false, 'SECURITY INVOKER: what the staff member sees is what the shop''s rules let them');
SELECT is((SELECT provolatile::text FROM pg_proc WHERE oid = 'public.order_customer_pick(text,text,integer)'::regprocedure), 's', 'STABLE: it only reads');
SELECT has_index('public', 'orders', 'idx_orders_tenant_created', 'the shop''s latest orders have their index');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"a8a00000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);

SELECT is(
  ARRAY(SELECT name FROM public.order_customer_pick(NULL, NULL)),
  ARRAY['سعد القائمة', 'خالد القائمة', 'تركي القائمة', 'ناصر القائمة', 'فهد القائمة']::text[],
  'no search: the last dealings first, then no orders, the newest customer first');
SELECT is((SELECT last_order_at IS NULL FROM public.order_customer_pick(NULL, NULL) WHERE name = 'فهد القائمة'), true, 'a cancelled order is not a dealing');
SELECT is((SELECT last_order_at::date FROM public.order_customer_pick(NULL, NULL) WHERE name = 'سعد القائمة'), (now() - interval '2 days')::date, 'last_order_at is the last order');
SELECT is((SELECT count(*)::int FROM public.order_customer_pick(NULL, NULL, 2)), 2, 'p_limit caps the list');
SELECT is(ARRAY(SELECT name FROM public.order_customer_pick(NULL, 'سعد')), ARRAY['سعد القائمة']::text[], 'by name: this shop''s سعد, not the other''s');
SELECT is(ARRAY(SELECT name FROM public.order_customer_pick(NULL, 'النخيل')), ARRAY['ناصر القائمة']::text[], 'by the company''s name');
SELECT is(ARRAY(SELECT name FROM public.order_customer_pick('551110004', NULL)), ARRAY['خالد القائمة']::text[], 'by mobile (the digits the page cleaned)');
SELECT is((SELECT count(*)::int FROM public.order_customer_pick('551110009', NULL)), 0, 'the other shop''s mobile finds nothing');
SELECT is((SELECT count(*)::int FROM public.order_customer_pick(NULL, 'لا يوجد أبداً')), 0, 'a search with no match: none');

SELECT set_config('request.jwt.claims', '{"sub":"a8a00000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SELECT is(ARRAY(SELECT name FROM public.order_customer_pick(NULL, NULL)), ARRAY['سعد القائمة ب']::text[], 'the other shop''s cashier sees their own customer only');

SELECT set_config('request.jwt.claims', '{"sub":"a8a00000-0000-4000-8000-0000000000f9","role":"authenticated"}', true);
SELECT is((SELECT count(*)::int FROM public.order_customer_pick(NULL, NULL)), 0, 'someone with no shop: none');

SELECT * FROM finish();
ROLLBACK;
