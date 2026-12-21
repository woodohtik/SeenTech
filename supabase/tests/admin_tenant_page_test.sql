-- seen-admin-tenant-page-task.md, phase 1 (20270302000000_admin_tenant_page.sql):
--  * app_platform_role(): the platform member's role, under app_is_platform_billing's terms;
--  * admin_get_tenant_page: read by the four platform roles, refused to a shop's owner and staff;
--    its 60 days of sales match a sum by hand, and nothing in it names one of the shop's customers;
--  * admin_update_tenant_profile: each role changes what question 1 lets it, a field outside that
--    refuses the whole edit, and every edit leaves an audit line with the old and new values;
--  * admin_tenant_timeline: the edit is there under who made it, filtered by kind, paged by time;
--  * saas_tenant_notes: the team reads and adds; nobody changes or removes; a shop sees none.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/admin_tenant_page_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(48);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('a7a00000-0000-4000-8000-0000000000f1', 'atp-super@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000f2', 'atp-support@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000f3', 'atp-billing@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000f4', 'atp-sales@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000f5', 'atp-gone@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000f6', 'atp-mfa@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000a1', 'atp-owner@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000a2', 'atp-cashier@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('a7a00000-0000-4000-8000-0000000000f1', 'atp-super@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000f2', 'atp-support@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000a1', 'atp-owner@example.invalid'),
  ('a7a00000-0000-4000-8000-0000000000a2', 'atp-cashier@example.invalid');
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('a7a00000-0000-4000-8000-0000000000f1', 'سوبر الاختبار', 'atp-super@example.invalid', 'super_admin', true, false),
  ('a7a00000-0000-4000-8000-0000000000f2', 'دعم الاختبار', 'atp-support@example.invalid', 'support_tech', true, false),
  ('a7a00000-0000-4000-8000-0000000000f3', 'فوترة الاختبار', 'atp-billing@example.invalid', 'billing_admin', true, false),
  ('a7a00000-0000-4000-8000-0000000000f4', 'مبيعات الاختبار', 'atp-sales@example.invalid', 'sales', true, false),
  ('a7a00000-0000-4000-8000-0000000000f5', 'موقوف', 'atp-gone@example.invalid', 'super_admin', false, false),
  ('a7a00000-0000-4000-8000-0000000000f6', 'بتحقق ثنائي', 'atp-mfa@example.invalid', 'super_admin', true, true);
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, city, address, status, is_test, vertical, subscription_status, is_trial) VALUES
  ('a7b00000-0000-4000-8000-000000000001', 'محل صفحة الإدارة', 'atp-owner@example.invalid', 'a7a00000-0000-4000-8000-0000000000a1',
   '0500018001', 'الرياض', 'شارع الاختبار', 'active', true, 'mens_tailoring', 'trial', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('a7c00000-0000-4000-8000-000000000001', 'a7b00000-0000-4000-8000-000000000001', 'a7a00000-0000-4000-8000-0000000000a1', 'المالك', 'atp-owner@example.invalid', 'owner', 'active'),
  ('a7c00000-0000-4000-8000-000000000002', 'a7b00000-0000-4000-8000-000000000001', 'a7a00000-0000-4000-8000-0000000000a2', 'الكاشير', 'atp-cashier@example.invalid', 'cashier', 'active');
INSERT INTO public.customers (tenant_id, name, phone, created_at) VALUES
  ('a7b00000-0000-4000-8000-000000000001', 'عميل سري جداً', '0599990001', now()),
  ('a7b00000-0000-4000-8000-000000000001', 'عميل ثاني', '0599990002', now() - interval '2 days'),
  ('a7b00000-0000-4000-8000-000000000001', 'عميل قديم', '0599990003', now() - interval '40 days');
-- 60 days: today 100 (and 50 cancelled, not counted), 3 days ago 200, 40 days ago 70; 70 days ago 999 is outside.
INSERT INTO public.orders (tenant_id, customer_name, order_number, delivery_date, status, total_amount, created_by, created_at) VALUES
  ('a7b00000-0000-4000-8000-000000000001', 'عميل سري جداً', 1, now(), 'cutting', 100, 'a7c00000-0000-4000-8000-000000000002', now()),
  ('a7b00000-0000-4000-8000-000000000001', 'عميل سري جداً', 2, now(), 'cancelled', 50, NULL, now()),
  ('a7b00000-0000-4000-8000-000000000001', 'عميل ثاني', 3, now(), 'ready', 200, NULL, now() - interval '3 days'),
  ('a7b00000-0000-4000-8000-000000000001', 'عميل قديم', 4, now(), 'delivered', 70, NULL, now() - interval '40 days'),
  ('a7b00000-0000-4000-8000-000000000001', 'عميل قديم', 5, now(), 'delivered', 999, NULL, now() - interval '70 days');
INSERT INTO public.employee_activity_logs (tenant_id, staff_id, staff_name, action, details, occurred_at) VALUES
  ('a7b00000-0000-4000-8000-000000000001', 'a7c00000-0000-4000-8000-000000000002', 'الكاشير', 'edit_measurements', 'مقاسات عميل سري جداً', now() - interval '1 hour');
INSERT INTO public.saas_subscription_payments (tenant_id, plan_name, amount, receipt_number, created_at) VALUES
  ('a7b00000-0000-4000-8000-000000000001', 'الأساسية', 990, 'R-1', now() - interval '5 days');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;

-- app_platform_role
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.app_platform_role(), 'super_admin', 'the super admin');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f2","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.app_platform_role(), 'support_tech', 'support');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f3","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.app_platform_role(), 'billing_admin', 'billing');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f4","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.app_platform_role(), 'sales', 'sales: the role the team page always offered');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SELECT is(public.app_platform_role(), NULL, 'a shop''s owner has no platform role');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f5","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.app_platform_role(), NULL, 'a member switched off has none');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f6","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.app_platform_role(), NULL, 'two-factor on, in a one-factor session: none');

-- The page, read by the four roles
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') #>> '{tenant,name}', 'محل صفحة الإدارة', 'the super admin reads the page');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f2","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') #>> '{tenant,name}', 'محل صفحة الإدارة', 'support reads it');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f3","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') #>> '{tenant,name}', 'محل صفحة الإدارة', 'billing reads it');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f4","role":"authenticated","aal":"aal1"}', true);
SELECT is(public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') #>> '{tenant,name}', 'محل صفحة الإدارة', 'sales reads it');

-- and refused to the shop
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SELECT throws_ok($$SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001')$$, '42501', NULL, 'the owner cannot read the admin page');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
SELECT throws_ok($$SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001')$$, '42501', NULL, 'nor a cashier');
SELECT throws_ok($$SELECT * FROM public.admin_tenant_timeline('a7b00000-0000-4000-8000-000000000001')$$, '42501', NULL, 'nor its timeline');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"name":"x"}')$$, '42501', NULL, 'nor edit through it');

-- The numbers, against a sum by hand
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f4","role":"authenticated","aal":"aal1"}', true);
SELECT is((SELECT sum((d ->> 'sales')::numeric) FROM (SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') AS p) _page, jsonb_array_elements(p -> 'series') d), 370::numeric,
          '60 days of sales: 100 + 200 + 70, without the cancelled 50 or the 999 from 70 days ago');
SELECT is((SELECT sum((d ->> 'sales')::numeric) FROM (SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') AS p) _page, jsonb_array_elements(p -> 'series') d
            WHERE (d ->> 'day')::date > (now() AT TIME ZONE 'Asia/Riyadh')::date - 30), 300::numeric, 'the last 30 days: 300');
SELECT is((SELECT jsonb_array_length(p -> 'series') FROM (SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') AS p) _page), 60, 'one line a day, 60 days');
SELECT is((SELECT p #>> '{presence,active_now,0,name}' FROM (SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') AS p) _page), 'الكاشير', 'who worked in the last two hours');
SELECT is((SELECT p #>> '{presence,shift_hours_30d}' FROM (SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') AS p) _page), NULL, 'no closed shift: no average, not a zero');
SELECT is((SELECT (p #>> '{counts,customers}') || '/' || (p #>> '{counts,customers_new_7d}') FROM (SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') AS p) _page), '3/2', 'customers: 3, 2 new this week');
SELECT is((SELECT (p #>> '{readiness,has_customers}') || (p #>> '{readiness,has_shift}') || (p #>> '{readiness,zatca_linked}') FROM (SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') AS p) _page),
          'truefalsefalse', 'ready: customers yes, a shift no, ZATCA no');
SELECT ok((SELECT p::text NOT LIKE '%عميل سري%' FROM (SELECT public.admin_get_tenant_page('a7b00000-0000-4000-8000-000000000001') AS p) _page), 'no customer of the shop is named on the page');

-- Edits by role
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f2","role":"authenticated","aal":"aal1"}', true);
SELECT lives_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"phone":"0550000100"}')$$, 'support changes the phone');
RESET ROLE;
SELECT is((SELECT phone FROM public.tenants WHERE id = 'a7b00000-0000-4000-8000-000000000001'), '0550000100', 'and it is saved');
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE target_tenant_id = 'a7b00000-0000-4000-8000-000000000001'
                    AND action = 'tenant_profile_updated' AND performed_by = 'a7a00000-0000-4000-8000-0000000000f2'
                    AND metadata #>> '{changes,phone,old}' = '0500018001' AND metadata #>> '{changes,phone,new}' = '0550000100'
                    AND metadata ->> 'actor_name' = 'دعم الاختبار'),
          'the audit line: who, the old and the new phone');
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"vat_number":"300000000000003"}')$$, '42501', NULL, 'support cannot change the VAT number');
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"phone":"0550000222","vat_number":"300000000000003"}')$$, '42501', NULL, 'one field outside refuses the whole edit');
RESET ROLE;
SELECT is((SELECT phone FROM public.tenants WHERE id = 'a7b00000-0000-4000-8000-000000000001'), '0550000100', 'the phone of the refused edit was not saved');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f3","role":"authenticated","aal":"aal1"}', true);
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"name":"x"}')$$, '42501', NULL, 'billing changes nothing');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f4","role":"authenticated","aal":"aal1"}', true);
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"name":"x"}')$$, '42501', NULL, 'sales changes nothing');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"vat_number":"12345"}')$$, '22023', NULL, 'a wrong VAT number is refused');
SELECT lives_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"vat_number":"300000000000003","is_test":false}')$$, 'the super admin changes the VAT number and the test flag');
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('a7b00000-0000-4000-8000-000000000001', '{"name":"  "}')$$, '22023', NULL, 'an empty name is refused');

-- A tab's rows, for every role: here sales, who could not read staff or payments straight
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f4","role":"authenticated","aal":"aal1"}', true);
SELECT is((SELECT jsonb_array_length(public.admin_tenant_section('a7b00000-0000-4000-8000-000000000001', 'team') -> 'staff')), 2, 'sales sees the shop''s two people');
SELECT is((SELECT public.admin_tenant_section('a7b00000-0000-4000-8000-000000000001', 'subscription') #>> '{payments,0,receipt}'), 'R-1', 'and its payment');
SELECT throws_ok($$SELECT public.admin_tenant_section('a7b00000-0000-4000-8000-000000000001', 'customers')$$, '22023', NULL, 'no section but the three');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SELECT throws_ok($$SELECT public.admin_tenant_section('a7b00000-0000-4000-8000-000000000001', 'team')$$, '42501', NULL, 'the owner cannot read it through here');

-- The timeline
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f4","role":"authenticated","aal":"aal1"}', true);
SELECT ok(EXISTS (SELECT 1 FROM public.admin_tenant_timeline('a7b00000-0000-4000-8000-000000000001', ARRAY['admin'])
            WHERE title_key = 'audit.tenant_profile_updated' AND actor_name = 'دعم الاختبار' AND actor_role = 'support_tech'
              AND params #>> '{changes,phone,new}' = '0550000100'), 'the phone edit is in the timeline under who made it');
SELECT ok((SELECT bool_and(params::text NOT LIKE '%عميل%' AND coalesce(actor_name, '') NOT LIKE '%عميل%')
             FROM public.admin_tenant_timeline('a7b00000-0000-4000-8000-000000000001', NULL, NULL, 100)), 'no customer named in the timeline');
SELECT is((SELECT count(*)::int FROM public.admin_tenant_timeline('a7b00000-0000-4000-8000-000000000001', ARRAY['money'], NULL, 100) WHERE kind <> 'money'), 0, 'filtered to money: money only');
SELECT is((SELECT count(*)::int FROM public.admin_tenant_timeline('a7b00000-0000-4000-8000-000000000001', NULL, now() - interval '2 days', 100)
            WHERE occurred_at >= now() - interval '2 days'), 0, 'the next page: older than the last line only');

-- Notes
SELECT lives_ok($$INSERT INTO public.saas_tenant_notes (tenant_id, body, author_uid, author_name) VALUES ('a7b00000-0000-4000-8000-000000000001', 'طلب تدريب للكاشير', 'someone-else', 'اسم مزوّر')$$, 'sales adds a note');
SELECT is((SELECT author_name || '|' || author_uid FROM public.saas_tenant_notes WHERE tenant_id = 'a7b00000-0000-4000-8000-000000000001'),
          'مبيعات الاختبار|a7a00000-0000-4000-8000-0000000000f4', 'written as the caller, whatever was sent');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SELECT is((SELECT count(*)::int FROM public.saas_tenant_notes WHERE tenant_id = 'a7b00000-0000-4000-8000-000000000001'), 0, 'the shop sees no notes on itself');
SELECT throws_ok($$INSERT INTO public.saas_tenant_notes (tenant_id, body, author_uid) VALUES ('a7b00000-0000-4000-8000-000000000001', 'x', 'a7a00000-0000-4000-8000-0000000000a1')$$, '42501', NULL, 'nor writes one');
SELECT set_config('request.jwt.claims', '{"sub":"a7a00000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
SELECT throws_ok($$UPDATE public.saas_tenant_notes SET body = 'تعديل' WHERE tenant_id = 'a7b00000-0000-4000-8000-000000000001'$$, '42501', NULL, 'a note is never changed');
SELECT throws_ok($$DELETE FROM public.saas_tenant_notes WHERE tenant_id = 'a7b00000-0000-4000-8000-000000000001'$$, '42501', NULL, 'nor removed');

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
