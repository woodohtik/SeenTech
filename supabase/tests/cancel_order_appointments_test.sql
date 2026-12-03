-- seen-live-audit-round5-2026-12-03-task.md, found checking M3 on staging:
-- a cancelled order's booked appointment stayed «محجوز» and kept showing in
-- the dashboard's appointments. cancel_order cancels the order's scheduled
-- appointments; one already done stays done.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/cancel_order_appointments_test.sql
BEGIN;
SELECT plan(2);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone)
VALUES ('a6a6a6a6-0000-0000-0000-000000000001', 'Cancel Appointments Test Tenant', 'owner@cancel-appt.test.invalid', '0500000061');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status)
VALUES ('a6a6a6a6-0000-0000-0000-000000000002', 'a6a6a6a6-0000-0000-0000-000000000001',
        'a6a6a6a6-0000-0000-0000-000000000003', 'Cancel Owner', 'owner@cancel-appt.test.invalid', 'owner', NULL, 'active');
INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status)
VALUES ('a6a6a6a6-0000-0000-0000-000000000005', 'a6a6a6a6-0000-0000-0000-000000000001',
        'a6a6a6a6-0000-0000-0000-000000000002', 'Cancel Owner', 0, 'open');
INSERT INTO public.orders (id, tenant_id, order_number, customer_name, delivery_date, total_amount, paid_amount, status)
VALUES ('a6a6a6a6-0000-0000-0000-000000000011', 'a6a6a6a6-0000-0000-0000-000000000001', 1, 'Bank', now(), 300, 100, 'measurements_taken'),
       ('a6a6a6a6-0000-0000-0000-000000000012', 'a6a6a6a6-0000-0000-0000-000000000001', 2, 'Cash', now(), 200, 50, 'measurements_taken');
INSERT INTO public.appointments (id, tenant_id, order_id, kind, starts_at, status) VALUES
  ('a6a6a6a6-0000-0000-0000-000000000021', 'a6a6a6a6-0000-0000-0000-000000000001', 'a6a6a6a6-0000-0000-0000-000000000011', 'fitting', now() + interval '1 day', 'scheduled'),
  ('a6a6a6a6-0000-0000-0000-000000000022', 'a6a6a6a6-0000-0000-0000-000000000001', 'a6a6a6a6-0000-0000-0000-000000000011', 'fitting', now() - interval '1 day', 'done');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a6a6a6a6-0000-0000-0000-000000000003"}';
SELECT public.cancel_order('a6a6a6a6-1000-0000-0000-000000000001', 'a6a6a6a6-0000-0000-0000-000000000011', 'العميل عدل', 'bank_transfer');
RESET ROLE;

SELECT is((SELECT status::text FROM public.appointments WHERE id = 'a6a6a6a6-0000-0000-0000-000000000021'), 'cancelled',
  'the coming appointment of a cancelled order is cancelled');
SELECT is((SELECT status::text FROM public.appointments WHERE id = 'a6a6a6a6-0000-0000-0000-000000000022'), 'done',
  'an appointment already done stays done');

SELECT * FROM finish();
ROLLBACK;
