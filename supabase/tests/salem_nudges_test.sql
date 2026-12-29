-- seen-salem-employee-task.md, phase 4: Salem writes first. Each employee gets a topic once (two tabs never
-- send it twice); his tables are the server's alone; salem_shop_facts reads the shop's day in Riyadh and
-- never counts a test order; the cleanup takes his messages and the finished reminders after 30 days.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/salem_nudges_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(19);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'Nudge Shop', 'sn-owner@example.invalid', 'b7610000-0000-4000-8000-0000000000a1', '0500018201', 'active', true, 'mens_tailoring', 'active', false),
  ('b7710000-0000-4000-8000-000000000002', 'Empty Shop', 'sn-empty@example.invalid', 'b7610000-0000-4000-8000-0000000000a2', '0500018202', 'active', true, 'mens_tailoring', 'active', false);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('b7510000-0000-4000-8000-0000000000a1', 'b7710000-0000-4000-8000-000000000001', 'b7610000-0000-4000-8000-0000000000a1', 'Owner', 'sn-o@example.invalid', 'owner', 'active');
INSERT INTO public.customers (id, tenant_id, name, phone) VALUES
  ('b7410000-0000-4000-8000-0000000000a1', 'b7710000-0000-4000-8000-000000000001', 'زبون', '0500018211');
-- 11 due today at the tailor; 12 two days late; 13 ready for 5 days; 14 six days in sewing (due later);
-- 15 due today but a test order; 16 delivered yesterday.
INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, delivery_date, order_date, total_amount, paid_amount, status, kind, is_test, created_at) VALUES
  ('b7310000-0000-4000-8000-000000000011', 'b7710000-0000-4000-8000-000000000001', 'b7410000-0000-4000-8000-0000000000a1', 'زبون', 11, (now() AT TIME ZONE 'Asia/Riyadh')::date + time '18:00' AT TIME ZONE 'Asia/Riyadh', now(), 100, 0, 'sewing', 'tailoring', false, now()),
  ('b7310000-0000-4000-8000-000000000012', 'b7710000-0000-4000-8000-000000000001', 'b7410000-0000-4000-8000-0000000000a1', 'زبون', 12, now() - interval '2 days', now(), 100, 0, 'cutting', 'tailoring', false, now()),
  ('b7310000-0000-4000-8000-000000000013', 'b7710000-0000-4000-8000-000000000001', 'b7410000-0000-4000-8000-0000000000a1', 'زبون', 13, now() + interval '2 days', now() - interval '9 days', 100, 0, 'ready', 'tailoring', false, now() - interval '9 days'),
  ('b7310000-0000-4000-8000-000000000014', 'b7710000-0000-4000-8000-000000000001', 'b7410000-0000-4000-8000-0000000000a1', 'زبون', 14, now() + interval '5 days', now() - interval '8 days', 100, 0, 'sewing', 'tailoring', false, now() - interval '8 days'),
  ('b7310000-0000-4000-8000-000000000015', 'b7710000-0000-4000-8000-000000000001', 'b7410000-0000-4000-8000-0000000000a1', 'زبون', 15, (now() AT TIME ZONE 'Asia/Riyadh')::date + time '18:00' AT TIME ZONE 'Asia/Riyadh', now(), 100, 0, 'sewing', 'tailoring', true, now()),
  ('b7310000-0000-4000-8000-000000000016', 'b7710000-0000-4000-8000-000000000001', 'b7410000-0000-4000-8000-0000000000a1', 'زبون', 16, now() - interval '1 day', now() - interval '3 days', 100, 100, 'delivered', 'tailoring', false, now() - interval '3 days');
INSERT INTO public.order_history (tenant_id, order_id, status, updated_at) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'b7310000-0000-4000-8000-000000000013', 'ready', now() - interval '5 days'),
  ('b7710000-0000-4000-8000-000000000001', 'b7310000-0000-4000-8000-000000000014', 'sewing', now() - interval '6 days'),
  ('b7710000-0000-4000-8000-000000000001', 'b7310000-0000-4000-8000-000000000016', 'delivered', ((now() AT TIME ZONE 'Asia/Riyadh')::date - 1 + time '12:00') AT TIME ZONE 'Asia/Riyadh');
INSERT INTO public.shifts (tenant_id, staff_id, staff_name, status, start_time) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'b7510000-0000-4000-8000-0000000000a1', 'Owner', 'open', now() - interval '2 days');
INSERT INTO public.tax_invoices (tenant_id, invoice_number, subtotal, total_amount, signed_at, zatca_status, created_at) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'INV-212', 100, 115, now() - interval '2 hours', 'rejected', now() - interval '2 hours'),
  ('b7710000-0000-4000-8000-000000000001', 'INV-213', 100, 115, now() - interval '2 hours', 'reported', now() - interval '2 hours');
SET session_replication_role = DEFAULT;

-- His tables are the server's alone.
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.salem_nudges'::regclass), 'salem_nudges has RLS on');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.salem_reminders'::regclass), 'salem_reminders has RLS on');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.salem_nudge_prefs'::regclass), 'salem_nudge_prefs has RLS on');
SELECT ok(NOT has_table_privilege('authenticated', 'public.salem_nudges', 'SELECT'), 'a signed-in browser cannot read his messages');
SELECT ok(NOT has_function_privilege('authenticated', 'public.salem_shop_facts(uuid, uuid)', 'EXECUTE'), 'nor call the facts');

-- Once per employee and topic.
INSERT INTO public.salem_nudges (tenant_id, staff_id, kind, dedup_key, body) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'b7510000-0000-4000-8000-0000000000a1', 'welcome', 'welcome:today', 'صباح الخير');
SELECT throws_ok($$INSERT INTO public.salem_nudges (tenant_id, staff_id, kind, dedup_key, body) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'b7510000-0000-4000-8000-0000000000a1', 'welcome', 'welcome:today', 'صباح الخير')$$,
  '23505', NULL, 'the same topic twice for the same employee: refused (two tabs)');
SELECT lives_ok($$INSERT INTO public.salem_nudges (tenant_id, staff_id, kind, dedup_key, body) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'b7510000-0000-4000-8000-0000000000b2', 'welcome', 'welcome:today', 'صباح الخير')$$,
  'another employee gets it too');

-- The facts.
SELECT is((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') -> 'dueToday' ->> 'count')::int, 1, 'due today: one -- the test order is not counted');
SELECT is((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') -> 'dueToday' -> 'orders' -> 0 ->> 'n')::int, 11, 'due today: order 11');
SELECT is((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') -> 'overdue' -> 'orders' -> 0 ->> 'days')::int, 2, 'late: order 12, by 2 days');
SELECT is((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') -> 'readyWaiting' -> 'orders' -> 0 ->> 'n')::int, 13, 'ready for 3 days or more: order 13');
SELECT is((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') -> 'stuck' ->> 'count')::int, 1, 'four days or more in one stage: one');
SELECT is((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') -> 'stuck' -> 'orders' -> 0 ->> 'status'), 'sewing', 'order 14, in sewing');
SELECT ok((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') ->> 'openShiftSinceYesterday')::boolean, 'a shift open since before today');
SELECT is((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') -> 'zatcaUnsent' ->> 'first'), 'INV-212', 'the invoice ZATCA did not take; the reported one is not counted');
SELECT is((public.salem_shop_facts('b7710000-0000-4000-8000-000000000001') ->> 'deliveredYesterday')::int, 1, 'delivered yesterday, by Riyadh''s day');
SELECT ok(NOT (public.salem_shop_facts('b7710000-0000-4000-8000-000000000002') ->> 'hasOrders')::boolean, 'a new shop has no orders');

-- The cleanup.
INSERT INTO public.salem_nudges (tenant_id, staff_id, kind, dedup_key, body, created_at) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'b7510000-0000-4000-8000-0000000000a1', 'overdue', 'old', 'قديمة', now() - interval '31 days');
INSERT INTO public.salem_reminders (tenant_id, staff_id, body, due_at, delivered_at) VALUES
  ('b7710000-0000-4000-8000-000000000001', 'b7510000-0000-4000-8000-0000000000a1', 'قديم', now() - interval '40 days', now() - interval '40 days'),
  ('b7710000-0000-4000-8000-000000000001', 'b7510000-0000-4000-8000-0000000000a1', 'بكرة', now() + interval '1 day', NULL);
SELECT public.cleanup_assistant_conversations();
SELECT is((SELECT count(*)::int FROM public.salem_nudges WHERE dedup_key = 'old'), 0, 'his messages go after 30 days');
SELECT is((SELECT array_agg(body)::text FROM public.salem_reminders WHERE tenant_id = 'b7710000-0000-4000-8000-000000000001'), '{بكرة}', 'a finished reminder goes; a waiting one stays');

SELECT * FROM finish();
ROLLBACK;
