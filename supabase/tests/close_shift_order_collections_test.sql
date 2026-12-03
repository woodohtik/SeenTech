-- seen-live-audit-round4-2026-12-03-task.md, findings M2 and M3: the shift
-- report showed «cash 360» against «sales 60» with nothing to explain the
-- 300 -- a payment taken in the shift for a tailoring order that was not sold
-- in it. close_shift now reports that money as orderCollections.
--
-- Run with: npx tsx scripts/db/pgtap-linked.ts supabase/tests/close_shift_order_collections_test.sql
BEGIN;
SELECT plan(4);

SET session_replication_role = replica;

INSERT INTO public.tenants (id, name, owner_email, phone)
VALUES ('a4a4a4a4-0000-0000-0000-000000000001', 'Order Collections Test Tenant', 'owner@order-collections.test.invalid', '0500000041');

INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status)
VALUES ('a4a4a4a4-0000-0000-0000-000000000002', 'a4a4a4a4-0000-0000-0000-000000000001',
        'a4a4a4a4-0000-0000-0000-000000000003', 'Collections Owner', 'owner@order-collections.test.invalid', 'owner', NULL, 'active');

INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, opening_balance, status)
VALUES ('a4a4a4a4-0000-0000-0000-000000000005', 'a4a4a4a4-0000-0000-0000-000000000001',
        'a4a4a4a4-0000-0000-0000-000000000002', 'Collections Owner', 0, 'open');

-- A till sale in this shift (60), and a tailoring order taken before it (300)
-- whose payment was received in this shift.
INSERT INTO public.orders (id, tenant_id, order_number, customer_name, delivery_date, total_amount, paid_amount, status, shift_id)
VALUES ('a4a4a4a4-0000-0000-0000-000000000011', 'a4a4a4a4-0000-0000-0000-000000000001', 1, 'Cash', now(), 60, 60, 'delivered',
        'a4a4a4a4-0000-0000-0000-000000000005'),
       ('a4a4a4a4-0000-0000-0000-000000000012', 'a4a4a4a4-0000-0000-0000-000000000001', 2, 'Tailoring', now(), 300, 300, 'delivered', NULL);

INSERT INTO public.payments (id, tenant_id, order_id, amount, method, shift_id)
VALUES ('a4a4a4a4-0000-0000-0000-000000000021', 'a4a4a4a4-0000-0000-0000-000000000001',
        'a4a4a4a4-0000-0000-0000-000000000011', 60, 'cash', 'a4a4a4a4-0000-0000-0000-000000000005'),
       ('a4a4a4a4-0000-0000-0000-000000000022', 'a4a4a4a4-0000-0000-0000-000000000001',
        'a4a4a4a4-0000-0000-0000-000000000012', 300, 'cash', 'a4a4a4a4-0000-0000-0000-000000000005');

SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"a4a4a4a4-0000-0000-0000-000000000003"}';

CREATE TEMP TABLE r ON COMMIT DROP AS
SELECT public.close_shift('a4a4a4a4-1000-0000-0000-000000000001'::uuid,
                          'a4a4a4a4-0000-0000-0000-000000000005'::uuid, 360, NULL) AS res;

SELECT is((SELECT (res->'totals'->>'totalSales')::numeric FROM r), 60::numeric,
  'sales are the till sale only');
SELECT is((SELECT (res->'totals'->>'cash')::numeric FROM r), 360::numeric,
  'cash is every cash payment taken in the shift');
SELECT is((SELECT (res->'totals'->>'orderCollections')::numeric FROM r), 300::numeric,
  'the tailoring order payment is reported as an order collection');
SELECT is((SELECT (res->>'expected_cash')::numeric FROM r), 360::numeric,
  'the expected cash is unchanged');

SELECT * FROM finish();
ROLLBACK;
