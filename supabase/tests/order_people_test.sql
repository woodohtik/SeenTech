-- seen-open-verticals-task.md, wave 3 (item 4): an order's people -- name,
-- size, embroidered name, department -- ticked off at delivery; the shop's own.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/order_people_test.sql
BEGIN;
SELECT plan(5);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('a0200000-0000-4000-8000-000000000001', 'Uniform Shop', 'ppl-shop@example.invalid', '0500016001', 'active', true, 'specialty_clothing'),
  ('a0200000-0000-4000-8000-000000000002', 'Other Shop', 'ppl-other@example.invalid', '0500016002', 'active', true, 'specialty_clothing');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b0200000-0000-4000-8000-000000000001', 'a0200000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('c0200000-0000-4000-8000-000000000001', 'a0200000-0000-4000-8000-000000000001', 'd0200000-0000-4000-8000-000000000001', 'Owner', 'ppl-own@example.invalid', 'owner', NULL, 'active', 'b0200000-0000-4000-8000-000000000001'),
  ('c0200000-0000-4000-8000-000000000002', 'a0200000-0000-4000-8000-000000000002', 'd0200000-0000-4000-8000-000000000002', 'Other', 'ppl-oth@example.invalid', 'owner', NULL, 'active', 'b0200000-0000-4000-8000-000000000001');
INSERT INTO public.orders (id, tenant_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, branch_id) VALUES
  ('90200000-0000-4000-8000-000000000001', 'a0200000-0000-4000-8000-000000000001', 'مستشفى', 1, now() + interval '9 days', 900, 0, 'measurements_taken', 'order_received', 'tailoring', 'b0200000-0000-4000-8000-000000000001');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"d0200000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  INSERT INTO public.order_people (tenant_id, order_id, name, size, embroidered_name, department, sort) VALUES
    ('a0200000-0000-4000-8000-000000000001', '90200000-0000-4000-8000-000000000001', 'د. سارة', 'M', 'Dr. Sara', 'الطوارئ', 1),
    ('a0200000-0000-4000-8000-000000000001', '90200000-0000-4000-8000-000000000001', 'أ. خالد', 'L', 'Khalid', 'المختبر', 2)
$$, 'the shop lists the order''s people');
SELECT lives_ok($$
  UPDATE public.order_people SET delivered = true, delivered_at = now() WHERE name = 'د. سارة'
$$, 'and ticks one off at delivery');
SELECT is((SELECT count(*) FILTER (WHERE delivered) || '/' || count(*) FROM public.order_people), '1/2', 'one of two delivered');
SET LOCAL request.jwt.claims = '{"sub":"d0200000-0000-4000-8000-000000000002"}';
SELECT is((SELECT count(*) FROM public.order_people), 0::bigint, 'another shop sees none of them');
SELECT throws_ok($$
  INSERT INTO public.order_people (tenant_id, order_id, name) VALUES ('a0200000-0000-4000-8000-000000000001', '90200000-0000-4000-8000-000000000001', 'x')
$$, '42501', NULL, 'nor adds to them');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
