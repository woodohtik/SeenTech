-- seen-permissions-audit-2026-12-10-task.md, phase 4: an alteration recorded on
-- an order with no tailor (order_alterations.tailor_id NULL) is closed by the
-- counter (orders.update_status, not the tailor role) -- not by anyone. The
-- extended permissions matrix found it: "tailor_id = me" was NULL there, which
-- made the whole check NULL, and the IF let every employee through.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/alteration_without_tailor_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(4);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test) VALUES
  ('a5100000-0000-4000-8000-0000000000a1', 'No Tailor', 'nt-own@example.invalid', '0500000d01', 'active', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('c5100000-0000-4000-8000-0000000000a1', 'a5100000-0000-4000-8000-0000000000a1', 'd5100000-0000-4000-8000-0000000000a1', 'Owner',      'nt-o@example.invalid', 'owner',      'active'),
  ('c5100000-0000-4000-8000-0000000000a2', 'a5100000-0000-4000-8000-0000000000a1', 'd5100000-0000-4000-8000-0000000000a2', 'Accountant', 'nt-a@example.invalid', 'accountant', 'active'),
  ('c5100000-0000-4000-8000-0000000000a3', 'a5100000-0000-4000-8000-0000000000a1', 'd5100000-0000-4000-8000-0000000000a3', 'Tailor',     'nt-t@example.invalid', 'tailor',     'active'),
  ('c5100000-0000-4000-8000-0000000000a4', 'a5100000-0000-4000-8000-0000000000a1', 'd5100000-0000-4000-8000-0000000000a4', 'Cashier',    'nt-c@example.invalid', 'cashier',    'active');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('e5100000-0000-4000-8000-0000000000a1', 'a5100000-0000-4000-8000-0000000000a1', 'عميل', '0500000d11');
INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, kind, assigned_tailor_id) VALUES
  ('95100000-0000-4000-8000-0000000000d1', 'a5100000-0000-4000-8000-0000000000a1', 'e5100000-0000-4000-8000-0000000000a1', 'عميل', 1, now(), 100, 100, 'delivered', 'tailoring', NULL);
INSERT INTO public.order_alterations (id, tenant_id, order_id, tailor_id, reason) VALUES
  ('f5100000-0000-4000-8000-0000000000e1', 'a5100000-0000-4000-8000-0000000000a1', '95100000-0000-4000-8000-0000000000d1', NULL, 'الكم طويل');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;

-- No orders.update_status: refused.
SET LOCAL request.jwt.claims = '{"sub":"d5100000-0000-4000-8000-0000000000a2"}';
SELECT throws_ok($$SELECT public.finish_order_alteration('f5100000-0000-4000-8000-0000000000e1')$$, '42501', NULL,
  'the accountant cannot close an alteration that has no tailor');

-- A tailor who is not the alteration's tailor (there is none): refused.
SET LOCAL request.jwt.claims = '{"sub":"d5100000-0000-4000-8000-0000000000a3"}';
SELECT throws_ok($$SELECT public.finish_order_alteration('f5100000-0000-4000-8000-0000000000e1')$$, '42501', NULL,
  'a tailor cannot close an alteration that is not theirs');

-- The counter closes it.
SET LOCAL request.jwt.claims = '{"sub":"d5100000-0000-4000-8000-0000000000a4"}';
SELECT lives_ok($$SELECT public.finish_order_alteration('f5100000-0000-4000-8000-0000000000e1')$$,
  'the cashier (orders.update_status) closes it');
RESET ROLE;
SELECT isnt((SELECT done_at FROM public.order_alterations WHERE id = 'f5100000-0000-4000-8000-0000000000e1'), NULL, 'and it is closed');

SELECT * FROM finish();
ROLLBACK;
