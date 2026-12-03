-- seen-live-audit-round3-2026-12-03-task.md, finding M2 (founder question 1,
-- default taken): a cash supplier voucher larger than the cash the drawer is
-- expected to hold is refused, instead of leaving the drawer below zero with
-- no warning. A bank transfer is not drawn from the drawer and is not checked.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/supplier_payment_drawer_check_test.sql
BEGIN;
SELECT plan(6);

SET session_replication_role = replica;

INSERT INTO public.tenants (id, name, owner_email, phone)
VALUES ('a3a3a3a3-0000-0000-0000-000000000001', 'Drawer Check Test Tenant', 'owner@drawer-check.test.invalid', '0500000031');

INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status)
VALUES ('a3a3a3a3-0000-0000-0000-000000000002', 'a3a3a3a3-0000-0000-0000-000000000001',
        'a3a3a3a3-0000-0000-0000-000000000003', 'Drawer Owner', 'owner@drawer-check.test.invalid', 'owner', NULL, 'active');

INSERT INTO public.suppliers (id, tenant_id, name, balance)
VALUES ('a3a3a3a3-0000-0000-0000-000000000004', 'a3a3a3a3-0000-0000-0000-000000000001', 'Drawer Supplier', 500);

-- An open shift that started with 100 in the drawer and nothing since.
INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status)
VALUES ('a3a3a3a3-0000-0000-0000-000000000005', 'a3a3a3a3-0000-0000-0000-000000000001',
        'a3a3a3a3-0000-0000-0000-000000000002', 'Drawer Owner', 100, 'open');

SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a3a3a3a3-0000-0000-0000-000000000003"}';

-- 1) 120 in cash from a drawer holding 100: refused, and the message says
--    how much the drawer holds.
SELECT throws_matching(
  $$ SELECT public.issue_supplier_payment(
       'a3a3a3a3-1000-0000-0000-000000000001'::uuid,
       'a3a3a3a3-0000-0000-0000-000000000004'::uuid,
       120, 'cash', 'a3a3a3a3-0000-0000-0000-000000000005'::uuid, NULL, NULL) $$,
  'الدرج فيه 100',
  'a cash voucher larger than the drawer is refused'
);

-- 2) The refused voucher left nothing behind: no payout, balance unchanged.
SELECT is(
  (SELECT count(*)::int FROM public.shift_entries WHERE shift_id = 'a3a3a3a3-0000-0000-0000-000000000005'),
  0,
  'the refused voucher wrote no drawer payout'
);

-- 3) 80 in cash fits in the drawer: accepted.
SELECT lives_ok(
  $$ SELECT public.issue_supplier_payment(
       'a3a3a3a3-1000-0000-0000-000000000002'::uuid,
       'a3a3a3a3-0000-0000-0000-000000000004'::uuid,
       80, 'cash', 'a3a3a3a3-0000-0000-0000-000000000005'::uuid, NULL, NULL) $$,
  'a cash voucher within the drawer is accepted'
);

-- 4) The drawer now holds 20, so 30 more in cash is refused.
SELECT throws_matching(
  $$ SELECT public.issue_supplier_payment(
       'a3a3a3a3-1000-0000-0000-000000000003'::uuid,
       'a3a3a3a3-0000-0000-0000-000000000004'::uuid,
       30, 'cash', 'a3a3a3a3-0000-0000-0000-000000000005'::uuid, NULL, NULL) $$,
  'الدرج فيه 20',
  'the check counts the payouts already made from this shift'
);

-- 5) A bank transfer is not drawn from the drawer: accepted whatever the drawer holds.
SELECT lives_ok(
  $$ SELECT public.issue_supplier_payment(
       'a3a3a3a3-1000-0000-0000-000000000004'::uuid,
       'a3a3a3a3-0000-0000-0000-000000000004'::uuid,
       300, 'bank_transfer', 'a3a3a3a3-0000-0000-0000-000000000005'::uuid, NULL, NULL) $$,
  'a bank transfer is not limited by the drawer'
);

-- 6) The drawer never went below zero.
SELECT is(
  (SELECT total FROM public.get_shift_cash_balance('a3a3a3a3-0000-0000-0000-000000000005')),
  20::numeric,
  'the drawer ends at 20, not below zero'
);

SELECT * FROM finish();
ROLLBACK;
