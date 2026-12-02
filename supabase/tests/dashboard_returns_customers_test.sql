-- seen-live-audit-round2-2026-12-02-task.md, M5 and M6 (found on staging):
-- a 60 sale returned in full still showed «Total Revenue 60» on the dashboard
-- (the reports said 0), and a walk-in sale with no customer made «Active
-- Customers 2» for a shop with one customer.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/dashboard_returns_customers_test.sql
BEGIN;
SELECT plan(4);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical) VALUES
  ('d5100000-0000-4000-8000-000000000001', 'Dash Shop', 'dash@example.invalid', 'e5100000-0000-4000-8000-000000000001', '0500018001', 'active', false, 'mens_tailoring');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('b5100000-0000-4000-8000-000000000001', 'd5100000-0000-4000-8000-000000000001', 'Main', 'x', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, status, branch_id) VALUES
  ('f5100000-0000-4000-8000-000000000001', 'd5100000-0000-4000-8000-000000000001', 'e5100000-0000-4000-8000-000000000001', 'Owner', 'dash-own@example.invalid', 'owner', NULL, 'active', 'b5100000-0000-4000-8000-000000000001');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('c5100000-0000-4000-8000-000000000001', 'd5100000-0000-4000-8000-000000000001', 'عميل', '0500018002');
-- A tailoring order for the customer, 150 not paid; a walk-in sale of 60, paid, then returned.
INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, status, total_amount, paid_amount, order_date, delivery_date, kind) VALUES
  ('05100000-0000-4000-8000-000000000001', 'd5100000-0000-4000-8000-000000000001', 'c5100000-0000-4000-8000-000000000001', 'عميل', 1, 'measurements_taken', 150, 0, now(), now() + interval '7 days', 'tailoring'),
  ('05100000-0000-4000-8000-000000000002', 'd5100000-0000-4000-8000-000000000001', NULL, 'عميل نقدي', 2, 'delivered', 60, 60, now(), now(), 'pos_sale');
INSERT INTO public.sales_returns (id, tenant_id, invoice_id, order_id, return_number, total_amount, refunded_amount, returned_at) VALUES
  ('5a100000-0000-4000-8000-000000000001', 'd5100000-0000-4000-8000-000000000001', gen_random_uuid(), '05100000-0000-4000-8000-000000000002', 'R-1', 60, 60, now());
SET session_replication_role = DEFAULT;

-- The owner, who may see the money.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"e5100000-0000-4000-8000-000000000001"}';

SELECT is((public.get_dashboard_stats('d5100000-0000-4000-8000-000000000001') -> 'filtered' ->> 'paid')::numeric, 0::numeric,
  'a sale returned in full is not revenue');
SELECT is((public.get_dashboard_stats('d5100000-0000-4000-8000-000000000001') -> 'filtered' ->> 'active_customers')::int, 1,
  'a walk-in sale is not a customer');
SELECT is((public.get_dashboard_stats('d5100000-0000-4000-8000-000000000001') -> 'filtered' ->> 'orders')::int, 2,
  'both orders still count as orders');
-- A return in another period is not taken off this one.
SELECT is((public.get_dashboard_stats('d5100000-0000-4000-8000-000000000001', NULL, '[]'::jsonb,
            jsonb_build_object('s', now() - interval '30 days', 'e', now() - interval '20 days')) -> 'filtered' ->> 'paid')::numeric, 0::numeric,
  'nothing taken off a period with no sales');

SELECT * FROM finish();
ROLLBACK;
