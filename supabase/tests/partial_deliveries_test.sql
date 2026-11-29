-- seen-open-verticals-task.md, wave 3 (item 6): partial deliveries -- a
-- delivery note with the quantity of each size, what is left showing, never
-- more than what is left.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/partial_deliveries_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(8);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ad100000-0000-4000-8000-000000000001', 'Uniform Shop', 'pd-shop@example.invalid', '0500013001', 'active', true, 'specialty_clothing'),
  ('ad100000-0000-4000-8000-000000000002', 'Other Shop', 'pd-other@example.invalid', '0500013002', 'active', true, 'specialty_clothing');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bd100000-0000-4000-8000-000000000001', 'ad100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cd100000-0000-4000-8000-000000000001', 'ad100000-0000-4000-8000-000000000001', 'dd100000-0000-4000-8000-000000000001', 'Owner', 'pd-own@example.invalid', 'owner', NULL, 'active', 'bd100000-0000-4000-8000-000000000001'),
  ('cd100000-0000-4000-8000-000000000002', 'ad100000-0000-4000-8000-000000000002', 'dd100000-0000-4000-8000-000000000002', 'Other', 'pd-oth@example.invalid', 'owner', NULL, 'active', 'bd100000-0000-4000-8000-000000000001');
INSERT INTO public.orders (id, tenant_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, branch_id) VALUES
  ('9d100000-0000-4000-8000-000000000001', 'ad100000-0000-4000-8000-000000000001', 'مدرسة', 1, now() + interval '9 days', 3000, 0, 'ready', 'ready', 'tailoring', 'bd100000-0000-4000-8000-000000000001');
INSERT INTO public.order_items (id, tenant_id, order_id, type, name, garment_type, quantity, price, attributes) VALUES
  ('8d100000-0000-4000-8000-000000000001', 'ad100000-0000-4000-8000-000000000001', '9d100000-0000-4000-8000-000000000001', 'custom', 'قميص مدرسي', 'قميص', 30, 50,
   '{"size_matrix":[{"size":"S","qty":10,"meters":1},{"size":"M","qty":20,"meters":1}]}'),
  ('8d100000-0000-4000-8000-000000000002', 'ad100000-0000-4000-8000-000000000001', '9d100000-0000-4000-8000-000000000001', 'custom', 'بنطلون', 'بنطلون', 4, 75, '{}');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"dd100000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.record_partial_delivery('9d100000-0000-4000-8000-000000000001',
    '[{"line_id":"8d100000-0000-4000-8000-000000000001","size":"S","qty":5},{"line_id":"8d100000-0000-4000-8000-000000000001","size":"M","qty":10},{"line_id":"8d100000-0000-4000-8000-000000000002","qty":2}]'::jsonb,
    'أمين المستودع', NULL)
$$, 'the first delivery: S 5, M 10, and 2 trousers');
SELECT is((SELECT public.order_delivery_remaining('9d100000-0000-4000-8000-000000000001')::text),
  '[{"qty": 5, "size": "S", "line_id": "8d100000-0000-4000-8000-000000000001"}, {"qty": 10, "size": "M", "line_id": "8d100000-0000-4000-8000-000000000001"}, {"qty": 2, "size": null, "line_id": "8d100000-0000-4000-8000-000000000002"}]',
  'what is left: S 5, M 10, 2 trousers');
SELECT throws_ok($$
  SELECT public.record_partial_delivery('9d100000-0000-4000-8000-000000000001',
    '[{"line_id":"8d100000-0000-4000-8000-000000000001","size":"S","qty":6}]'::jsonb, 'أمين', NULL)
$$, '22023', NULL, 'never more than what is left (6 S of 5)');
SELECT throws_ok($$
  SELECT public.record_partial_delivery('9d100000-0000-4000-8000-000000000001', '[]'::jsonb, 'أمين', NULL)
$$, '22023', NULL, 'a delivery has something in it');
SELECT lives_ok($$
  SELECT public.record_partial_delivery('9d100000-0000-4000-8000-000000000001',
    '[{"line_id":"8d100000-0000-4000-8000-000000000001","size":"S","qty":5},{"line_id":"8d100000-0000-4000-8000-000000000001","size":"M","qty":10},{"line_id":"8d100000-0000-4000-8000-000000000002","qty":2}]'::jsonb,
    'أمين المستودع', 'الدفعة الثانية')
$$, 'the second delivery: the rest');
SELECT is((SELECT count(*) FROM public.order_deliveries WHERE order_id = '9d100000-0000-4000-8000-000000000001'), 2::bigint, 'two delivery notes');
SELECT is((SELECT coalesce(sum((x->>'qty')::int), 0) FROM jsonb_array_elements(public.order_delivery_remaining('9d100000-0000-4000-8000-000000000001')) x),
  0::bigint, 'nothing is left');
SET LOCAL request.jwt.claims = '{"sub":"dd100000-0000-4000-8000-000000000002"}';
SELECT is((SELECT count(*) FROM public.order_deliveries), 0::bigint, 'another shop sees none of them');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
