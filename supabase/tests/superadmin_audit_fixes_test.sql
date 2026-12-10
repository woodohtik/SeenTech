-- seen-superadmin-audit-2026-12-10-task.md, phase 2 item 8
-- (20270224000000_superadmin_audit_fixes.sql):
--  * MRR counts a shop only with a payment covering today: a paid plan with no
--    payment adds 0; a year's 999 adds 83.25; a test shop's payment adds 0;
--  * the trial is extended only with a reason;
--  * a plan's max_staff = 0 is no limit (a limit of 1 still holds);
--  * the super admin changes an issued tax invoice of a test shop only; the
--    shop's own flows (a definer function) are as before;
--  * the billing admin approves and rejects subscription requests and reads
--    them; the support staff does not;
--  * two-factor becomes required on a date the team can read.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/superadmin_audit_fixes_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(23);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('5a000000-0000-4000-8000-0000000000f1', 'sa-admin@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000f2', 'sa-billing@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000f3', 'sa-support@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000a1', 'sa-owner@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000a2', 'sa-cashier1@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000a3', 'sa-cashier2@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('5a000000-0000-4000-8000-0000000000f1', 'sa-admin@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000f2', 'sa-billing@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000f3', 'sa-support@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000a1', 'sa-owner@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000a2', 'sa-cashier1@example.invalid'),
  ('5a000000-0000-4000-8000-0000000000a3', 'sa-cashier2@example.invalid');
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('5a000000-0000-4000-8000-0000000000f1', 'Admin', 'sa-admin@example.invalid', 'super_admin', true, false),
  ('5a000000-0000-4000-8000-0000000000f2', 'Billing', 'sa-billing@example.invalid', 'billing_admin', true, false),
  ('5a000000-0000-4000-8000-0000000000f3', 'Support', 'sa-support@example.invalid', 'support_tech', true, false);
SET session_replication_role = DEFAULT;
-- The report before any of this test's shops: what they add is measured against it.
CREATE TEMP TABLE before_report AS SELECT 1 AS k, NULL::jsonb AS r;
GRANT ALL ON before_report TO authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"5a000000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
UPDATE before_report SET r = public.get_saas_revenue_report();
RESET ROLE;
SET session_replication_role = replica;
INSERT INTO public.plans (id, name, price, billing_period, max_staff, is_active) VALUES
  ('sa-yearly', 'SA yearly', 999, 'year', 1, true),
  ('sa-open',   'SA open',   999, 'year', 0, true);
-- 01: real, on a paid plan, no payment; 02: real, paid for a year from yesterday;
-- 03: a test shop, paid; 04: on a trial; 05: a test shop's invoices; 06: no staff limit.
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial, plan_id) VALUES
  ('5a100000-0000-4000-8000-000000000001', 'SA Unpaid', 'sa1@example.invalid', '5a000000-0000-4000-8000-0000000000a1', '0500018001', 'active', false, 'mens_tailoring', 'active', false, 'sa-yearly'),
  ('5a100000-0000-4000-8000-000000000002', 'SA Paid',   'sa2@example.invalid', '5a000000-0000-4000-8000-0000000000a1', '0500018002', 'active', false, 'mens_tailoring', 'active', false, 'sa-yearly'),
  ('5a100000-0000-4000-8000-000000000003', 'SA Test',   'sa3@example.invalid', '5a000000-0000-4000-8000-0000000000a1', '0500018003', 'active', true,  'mens_tailoring', 'active', false, 'sa-yearly'),
  ('5a100000-0000-4000-8000-000000000004', 'SA Trial',  'sa4@example.invalid', '5a000000-0000-4000-8000-0000000000a1', '0500018004', 'active', false, 'mens_tailoring', 'locked', true,  'sa-yearly'),
  ('5a100000-0000-4000-8000-000000000006', 'SA Open',   'sa6@example.invalid', '5a000000-0000-4000-8000-0000000000a1', '0500018006', 'active', false, 'mens_tailoring', 'active', false, 'sa-open');
INSERT INTO public.orders (id, tenant_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, kind) VALUES
  ('5a300000-0000-4000-8000-000000000001', '5a100000-0000-4000-8000-000000000002', 'عميل', 1, now(), 100, 0, 'sewing', 'tailoring'),
  ('5a300000-0000-4000-8000-000000000002', '5a100000-0000-4000-8000-000000000003', 'عميل', 1, now(), 100, 0, 'sewing', 'tailoring');
INSERT INTO public.tax_invoices (id, tenant_id, order_id, invoice_number, subtotal, total_amount) VALUES
  ('5a200000-0000-4000-8000-000000000001', '5a100000-0000-4000-8000-000000000002', '5a300000-0000-4000-8000-000000000001', 'SA-REAL', 87, 100),
  ('5a200000-0000-4000-8000-000000000002', '5a100000-0000-4000-8000-000000000003', '5a300000-0000-4000-8000-000000000002', 'SA-TEST', 87, 100);
INSERT INTO public.subscription_requests (id, tenant_id, plan_id, payment_method, status) VALUES
  ('5a400000-0000-4000-8000-000000000001', '5a100000-0000-4000-8000-000000000001', 'sa-yearly', 'bank_transfer', 'pending');
SET session_replication_role = DEFAULT;


-- ---- 1. MRR ------------------------------------------------------------------
SELECT set_config('request.jwt.claims', '{"sub":"5a000000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT ok((public.get_saas_revenue_report()->'unpaid_paid_plan') ? '5a100000-0000-4000-8000-000000000001',
  'a real shop on a paid plan with no payment is listed as «paid plan, no payment»');
SELECT ok(NOT (public.get_saas_revenue_report()->'unpaid_paid_plan') ? '5a100000-0000-4000-8000-000000000003',
  'a test shop is not listed');
RESET ROLE;

INSERT INTO public.saas_subscription_payments (tenant_id, plan_id, plan_name, amount, payment_method, reference, period_start, period_end) VALUES
  ('5a100000-0000-4000-8000-000000000003', 'sa-yearly', 'SA yearly', 999, 'bank_transfer', 'SA-T', now() - interval '1 day', now() - interval '1 day' + interval '1 year');

SET LOCAL ROLE authenticated;
SELECT is((public.get_saas_revenue_report()->>'mrr')::numeric, (SELECT (r->>'mrr')::numeric FROM before_report),
  'a paid plan with no payment, and a test shop that paid, add nothing to MRR');
SELECT is((public.get_saas_revenue_report()->>'paying_shops')::int, (SELECT (r->>'paying_shops')::int FROM before_report),
  'nor to the paying shops');
RESET ROLE;

INSERT INTO public.saas_subscription_payments (tenant_id, plan_id, plan_name, amount, payment_method, reference, period_start, period_end) VALUES
  ('5a100000-0000-4000-8000-000000000002', 'sa-yearly', 'SA yearly', 999, 'bank_transfer', 'SA-P', now() - interval '1 day', now() - interval '1 day' + interval '1 year');

SET LOCAL ROLE authenticated;
SELECT is((public.get_saas_revenue_report()->>'mrr')::numeric - (SELECT (r->>'mrr')::numeric FROM before_report), 83.25::numeric,
  'a payment of 999 for a year covering today adds 83.25 to MRR');
SELECT is((public.get_saas_revenue_report()->>'paying_shops')::int - (SELECT (r->>'paying_shops')::int FROM before_report), 1,
  'and one paying shop');
SELECT is((public.get_saas_revenue_report()->>'mrr_prev')::numeric, (SELECT (r->>'mrr_prev')::numeric FROM before_report),
  'a month ago it did not cover the day: last month''s MRR is as it was');
SELECT is((public.get_saas_revenue_report()->>'arr')::numeric, round((public.get_saas_revenue_report()->>'mrr')::numeric * 12, 2),
  'ARR is MRR times twelve, from the report');
SELECT ok(NOT (public.get_saas_revenue_report()->'unpaid_paid_plan') ? '5a100000-0000-4000-8000-000000000002',
  'the shop that paid is not listed as unpaid');
RESET ROLE;

-- ---- 2. Extending a trial needs a reason -----------------------------------------
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.admin_extend_trial('5a100000-0000-4000-8000-000000000004', 7, '  ')$$, '22023', NULL,
  'an extension with no reason is refused');
SELECT throws_ok($$SELECT public.admin_extend_trial('5a100000-0000-4000-8000-000000000004'::uuid, 7)$$, '42883', NULL,
  'the version without a reason is gone');
SELECT lives_ok($$SELECT public.admin_extend_trial('5a100000-0000-4000-8000-000000000004', 7, 'طلب المالك وقت إضافي')$$,
  'with a reason it extends');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.saas_security_logs WHERE action = 'extend_trial' AND details LIKE '%5a100000-0000-4000-8000-000000000004%reason: طلب المالك وقت إضافي%'),
  'and the reason is in the security log');

-- ---- 3. max_staff = 0 is no limit ---------------------------------------------------
SELECT lives_ok($$INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('5a500000-0000-4000-8000-000000000001', '5a100000-0000-4000-8000-000000000006', '5a000000-0000-4000-8000-0000000000a2', 'C1', 'sa-cashier1@example.invalid', 'cashier', 'active'),
  ('5a500000-0000-4000-8000-000000000002', '5a100000-0000-4000-8000-000000000006', '5a000000-0000-4000-8000-0000000000a3', 'C2', 'sa-cashier2@example.invalid', 'cashier', 'active')$$,
  'a plan with max_staff 0 takes more than one active employee');
SELECT lives_ok($$INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('5a500000-0000-4000-8000-000000000003', '5a100000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-0000000000a2', 'C1', 'sa-cashier1@example.invalid', 'cashier', 'active')$$,
  'a plan with max_staff 1 takes one');
SELECT throws_ok($$INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('5a500000-0000-4000-8000-000000000004', '5a100000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-0000000000a3', 'C2', 'sa-cashier2@example.invalid', 'cashier', 'active')$$,
  '23514', NULL, 'and refuses a second: a limit above 0 still holds');

-- ---- 4. Issued tax invoices ------------------------------------------------------------
-- The table gives no one a delete; this rolled-back policy lets the trigger be what decides.
CREATE POLICY sa_test_delete ON public.tax_invoices FOR DELETE TO authenticated USING (true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$DELETE FROM public.tax_invoices WHERE id = '5a200000-0000-4000-8000-000000000001'$$, '42501', NULL,
  'the super admin cannot delete a real shop''s issued tax invoice');
SELECT lives_ok($$DELETE FROM public.tax_invoices WHERE id = '5a200000-0000-4000-8000-000000000002'$$,
  'a test shop''s, yes');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.tax_invoices WHERE id IN ('5a200000-0000-4000-8000-000000000001', '5a200000-0000-4000-8000-000000000002')), 1,
  'the real one is kept, the test one gone (and logged)');
-- The shop's own flows run as the definer (postgres): as before.
SELECT lives_ok($$UPDATE public.tax_invoices SET paid_amount = 100 WHERE id = '5a200000-0000-4000-8000-000000000001'$$,
  'a definer path (the payment sync) still updates a real shop''s invoice');

-- ---- 5. The billing admin and subscription requests -------------------------------------
SELECT set_config('request.jwt.claims', '{"sub":"5a000000-0000-4000-8000-0000000000f3","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.reject_subscription_request('5a400000-0000-4000-8000-000000000001', 'x')$$, '42501', NULL,
  'the support staff cannot reject a subscription request');
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"5a000000-0000-4000-8000-0000000000f2","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(EXISTS (SELECT 1 FROM public.subscription_requests WHERE id = '5a400000-0000-4000-8000-000000000001')
          AND EXISTS (SELECT 1 FROM public.saas_settings WHERE key = 'mfa_required_from'),
  'the billing admin reads the requests, and the date two-factor becomes required');
SELECT lives_ok($$SELECT public.reject_subscription_request('5a400000-0000-4000-8000-000000000001', 'لا يوجد تحويل')$$,
  'the billing admin rejects a request');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
