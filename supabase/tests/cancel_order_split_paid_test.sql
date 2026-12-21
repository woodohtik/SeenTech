-- seen-split-payment-task.md, phase 0 item 3: an order paid in two parts (cash and
-- network) is cancelled by cancel_order exactly as it is today: the whole paid
-- amount is refunded in the one method chosen at cancelling, and the two payment
-- rows stay as they were. cancel_order works from orders.paid_amount, never from
-- the payments by method, so the split payment needs no change in it.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/cancel_order_split_paid_test.sql
BEGIN;
SELECT plan(7);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone)
VALUES ('a6a6a6a6-0000-0000-0000-000000000001', 'Cancel Split Test Tenant', 'owner@cancel-split.test.invalid', '0500000061');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status)
VALUES ('a6a6a6a6-0000-0000-0000-000000000002', 'a6a6a6a6-0000-0000-0000-000000000001',
        'a6a6a6a6-0000-0000-0000-000000000003', 'Split Owner', 'owner@cancel-split.test.invalid', 'owner', NULL, 'active');
INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status)
VALUES ('a6a6a6a6-0000-0000-0000-000000000005', 'a6a6a6a6-0000-0000-0000-000000000001',
        'a6a6a6a6-0000-0000-0000-000000000002', 'Split Owner', 0, 'open');
INSERT INTO public.orders (id, tenant_id, order_number, customer_name, delivery_date, total_amount, paid_amount, status)
VALUES ('a6a6a6a6-0000-0000-0000-000000000011', 'a6a6a6a6-0000-0000-0000-000000000001', 1, 'Split', now(), 575, 0, 'measurements_taken');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a6a6a6a6-0000-0000-0000-000000000003"}';

-- Today's way of paying in two parts: two payments, one after the other.
SELECT lives_ok($$ SELECT public.record_order_payment('a6a6a6a6-2000-0000-0000-000000000001', 'a6a6a6a6-0000-0000-0000-000000000011',
                                                      200, 'cash', 'a6a6a6a6-0000-0000-0000-000000000005', 'نقدي') $$,
  'the cash part is paid');
SELECT lives_ok($$ SELECT public.record_order_payment('a6a6a6a6-2000-0000-0000-000000000002', 'a6a6a6a6-0000-0000-0000-000000000011',
                                                      375, 'network', 'a6a6a6a6-0000-0000-0000-000000000005', 'شبكة') $$,
  'the network part is paid');

-- 3) Cancelled with a cash refund: the whole 575 goes back, in cash.
SELECT is(((public.cancel_order('a6a6a6a6-1000-0000-0000-000000000001', 'a6a6a6a6-0000-0000-0000-000000000011',
                               'العميل عدل', 'cash'))->>'refunded')::numeric,
  575::numeric, 'the whole paid amount (200 cash + 375 network) is refunded');
RESET ROLE;

-- 4) The order is cancelled.
SELECT is((SELECT status::text FROM public.orders WHERE id = 'a6a6a6a6-0000-0000-0000-000000000011'),
  'cancelled', 'the order is cancelled');

-- 5) and 6) The two payment rows stay, with their methods.
SELECT is((SELECT count(*)::int FROM public.payments WHERE order_id = 'a6a6a6a6-0000-0000-0000-000000000011'),
  2, 'the two payments stay');
SELECT is((SELECT string_agg(method::text || ' ' || amount::text, ', ' ORDER BY amount) FROM public.payments
           WHERE order_id = 'a6a6a6a6-0000-0000-0000-000000000011'),
  'cash 200.00, network 375.00', 'each with its own method and amount');

-- 7) Cancelling again is refused, as for any cancelled order.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a6a6a6a6-0000-0000-0000-000000000003"}';
SELECT throws_ok($$ SELECT public.cancel_order(gen_random_uuid(), 'a6a6a6a6-0000-0000-0000-000000000011', 'مرة ثانية', 'cash') $$,
  '22023', NULL, 'a cancelled order cannot be cancelled again');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
