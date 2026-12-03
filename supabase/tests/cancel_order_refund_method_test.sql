-- seen-live-audit-round5-2026-12-03-task.md, M1 (founder question 1, default):
-- cancelling an order with a deposit always gave the money back in cash from
-- the drawer. The staff member now chooses: cash from the drawer, or a bank
-- transfer, which does not touch the drawer.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/cancel_order_refund_method_test.sql
BEGIN;
SELECT plan(6);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone)
VALUES ('a5a5a5a5-0000-0000-0000-000000000001', 'Cancel Refund Test Tenant', 'owner@cancel-refund.test.invalid', '0500000051');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status)
VALUES ('a5a5a5a5-0000-0000-0000-000000000002', 'a5a5a5a5-0000-0000-0000-000000000001',
        'a5a5a5a5-0000-0000-0000-000000000003', 'Cancel Owner', 'owner@cancel-refund.test.invalid', 'owner', NULL, 'active');
INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status)
VALUES ('a5a5a5a5-0000-0000-0000-000000000005', 'a5a5a5a5-0000-0000-0000-000000000001',
        'a5a5a5a5-0000-0000-0000-000000000002', 'Cancel Owner', 0, 'open');
INSERT INTO public.orders (id, tenant_id, order_number, customer_name, delivery_date, total_amount, paid_amount, status)
VALUES ('a5a5a5a5-0000-0000-0000-000000000011', 'a5a5a5a5-0000-0000-0000-000000000001', 1, 'Bank', now(), 300, 100, 'measurements_taken'),
       ('a5a5a5a5-0000-0000-0000-000000000012', 'a5a5a5a5-0000-0000-0000-000000000001', 2, 'Cash', now(), 200, 50, 'measurements_taken');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a5a5a5a5-0000-0000-0000-000000000003"}';

-- 1) A bank transfer refund.
SELECT is((public.cancel_order('a5a5a5a5-1000-0000-0000-000000000001', 'a5a5a5a5-0000-0000-0000-000000000011',
                               'العميل عدل', 'bank_transfer'))->>'refund_method',
  'bank_transfer', 'the refund is recorded as a bank transfer');
-- 2) The old call (no method) still refunds in cash.
SELECT is((public.cancel_order('a5a5a5a5-1000-0000-0000-000000000002', 'a5a5a5a5-0000-0000-0000-000000000012',
                               'العميل عدل'))->>'refund_method',
  'cash', 'without a method the refund is cash, as before');
RESET ROLE;

-- 3) and 4) Only the cash refund leaves the drawer.
SELECT is((SELECT COALESCE(sum(amount), 0) FROM public.shift_entries WHERE shift_id = 'a5a5a5a5-0000-0000-0000-000000000005' AND entry_type = 'payout'),
  50::numeric, 'only the cash refund (50) is paid out of the drawer');
SELECT ok((SELECT notes FROM public.order_history WHERE order_id = 'a5a5a5a5-0000-0000-0000-000000000011' AND status = 'cancelled') ~ 'حوالة',
  'the history says the 100 went back by transfer');

-- 5) A method the shop does not use for refunds is refused.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a5a5a5a5-0000-0000-0000-000000000003"}';
SELECT throws_ok($$ SELECT public.cancel_order(gen_random_uuid(), 'a5a5a5a5-0000-0000-0000-000000000011', 'مرة ثانية', 'partial') $$,
  '22023', NULL, 'an unknown refund method is refused');
RESET ROLE;

-- 6) Both orders are cancelled.
SELECT is((SELECT count(*)::int FROM public.orders WHERE tenant_id = 'a5a5a5a5-0000-0000-0000-000000000001' AND status = 'cancelled'),
  2, 'both orders are cancelled');

SELECT * FROM finish();
ROLLBACK;
