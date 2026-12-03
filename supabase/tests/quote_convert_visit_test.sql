-- seen-live-audit-round5-2026-12-03-task.md, M3 (founder question 3): a
-- measurement visit booked from a quote stayed with the quote when it became
-- an order (appointments.order_id stayed empty), so the order did not show it.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/quote_convert_visit_test.sql
BEGIN;
SELECT plan(2);
SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ab500000-0000-4000-8000-000000000001', 'Quote Convert Shop', 'qvv-shop@example.invalid', '0500050001', 'active', true, 'furniture');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('bb500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('cb500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000001', 'db500000-0000-4000-8000-000000000001',
   'Owner', 'qvv-own@example.invalid', 'owner', NULL, 'active', 'bb500000-0000-4000-8000-000000000001');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('eb500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000001', 'عميل التحويل', '0500050003');
-- The deposit goes to the caller's open shift (create_tailoring_order).
INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status) VALUES
  ('fb500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000001', 'cb500000-0000-4000-8000-000000000001', 'Owner', 0, 'open');
INSERT INTO public.quotes (id, tenant_id, customer_id, customer_name, status, quote_number, deposit_percent) VALUES
  ('9c500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000001', 'eb500000-0000-4000-8000-000000000001', 'عميل التحويل', 'approved', 1, 30),
  ('9c500000-0000-4000-8000-000000000002', 'ab500000-0000-4000-8000-000000000001', 'eb500000-0000-4000-8000-000000000001', 'عميل التحويل', 'approved', 2, 30);
INSERT INTO public.appointments (id, tenant_id, customer_id, kind, starts_at) VALUES
  ('aa500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000001', 'eb500000-0000-4000-8000-000000000001', 'measurement_visit', now() + interval '2 days');
UPDATE public.quotes SET appointment_id = 'aa500000-0000-4000-8000-000000000001' WHERE id = '9c500000-0000-4000-8000-000000000001';
INSERT INTO public.quote_lines (quote_id, tenant_id, option_key, kind, garment_type, name, quantity, price, sort) VALUES
  ('9c500000-0000-4000-8000-000000000001', 'ab500000-0000-4000-8000-000000000001', NULL, 'piece', 'كنب', 'كنب', 1, 400, 1),
  ('9c500000-0000-4000-8000-000000000002', 'ab500000-0000-4000-8000-000000000001', NULL, 'piece', 'كنب', 'كنب', 1, 400, 1);
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"db500000-0000-4000-8000-000000000001"}';
SELECT lives_ok($$
  SELECT public.convert_quote_to_order('9c500000-0000-4000-8000-000000000001', '9d500000-0000-4000-8000-000000000001', 0,
                                       now() + interval '10 days', 'cash')
$$, 'the quote with a booked visit becomes an order');
RESET ROLE;
SELECT is((SELECT order_id FROM public.appointments WHERE id = 'aa500000-0000-4000-8000-000000000001'),
  '9d500000-0000-4000-8000-000000000001'::uuid, 'the visit moves to the new order');

SELECT * FROM finish();
ROLLBACK;
