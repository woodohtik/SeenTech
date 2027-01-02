-- seen-moyasar-payments-task.md (20270325000000_moyasar_payments.sql):
--  * a paid link gives one year, one receipt and one referral reward, however many times it is applied;
--  * a wrong amount, a lifetime purpose and a payment used before give nothing;
--  * a failed attempt can still be paid; a locked shop opens; a shop the platform switched off stays off;
--  * a cashier and another shop do not read the links; nobody writes them from the browser.
--
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/moyasar_payments_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(27);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('6b000000-0000-4000-8000-0000000000a1', 'mp-owner1@example.invalid'),
  ('6b000000-0000-4000-8000-0000000000a2', 'mp-owner2@example.invalid'),
  ('6b000000-0000-4000-8000-0000000000a3', 'mp-cashier@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('6b000000-0000-4000-8000-0000000000a1', 'mp-owner1@example.invalid'),
  ('6b000000-0000-4000-8000-0000000000a2', 'mp-owner2@example.invalid'),
  ('6b000000-0000-4000-8000-0000000000a3', 'mp-cashier@example.invalid');
INSERT INTO public.plans (id, name, price, billing_period, max_staff, is_active) VALUES ('mp-year', 'MP yearly', 999, 'year', 0, true);
-- 01 pays early (30 days left); 02 is locked; 03 was switched off by the platform; 04 referred 02.
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial, plan_id, subscription_end_date, locked_at, purge_at) VALUES
  ('6b100000-0000-4000-8000-000000000001', 'MP Early',  'mp1@example.invalid', '6b000000-0000-4000-8000-0000000000a1', '0500019001', 'active',   true, 'mens_tailoring', 'active', false, 'mp-year', now() + interval '30 days', NULL, NULL),
  ('6b100000-0000-4000-8000-000000000002', 'MP Locked', 'mp2@example.invalid', '6b000000-0000-4000-8000-0000000000a2', '0500019002', 'active',   true, 'mens_tailoring', 'locked', true,  'mp-year', NULL, now() - interval '5 days', now() + interval '85 days'),
  ('6b100000-0000-4000-8000-000000000003', 'MP Off',    'mp3@example.invalid', NULL,                                   '0500019003', 'inactive', true, 'mens_tailoring', 'active', false, 'mp-year', now() - interval '1 day', NULL, NULL),
  ('6b100000-0000-4000-8000-000000000004', 'MP Referrer','mp4@example.invalid', NULL,                                  '0500019004', 'active',   true, 'mens_tailoring', 'active', false, 'mp-year', now() + interval '90 days', NULL, NULL);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('6b200000-0000-4000-8000-000000000001', '6b100000-0000-4000-8000-000000000001', '6b000000-0000-4000-8000-0000000000a1', 'Owner1', 'mp-owner1@example.invalid', 'owner', 'active'),
  ('6b200000-0000-4000-8000-000000000002', '6b100000-0000-4000-8000-000000000002', '6b000000-0000-4000-8000-0000000000a2', 'Owner2', 'mp-owner2@example.invalid', 'owner', 'active'),
  ('6b200000-0000-4000-8000-000000000003', '6b100000-0000-4000-8000-000000000001', '6b000000-0000-4000-8000-0000000000a3', 'Cashier', 'mp-cashier@example.invalid', 'cashier', 'active');
INSERT INTO public.referrals (referrer_tenant_id, referred_tenant_id, status, reward_amount, qualified_until) VALUES
  ('6b100000-0000-4000-8000-000000000004', '6b100000-0000-4000-8000-000000000002', 'pending', 50, now() + interval '30 days');
INSERT INTO public.billing_payments (id, tenant_id, purpose, plan_code, amount_halalas, mode, status, expires_at, moyasar_invoice_id) VALUES
  ('6b300000-0000-4000-8000-000000000001', '6b100000-0000-4000-8000-000000000001', 'subscription_annual', 'mp-year', 99900, 'test', 'pending', now() + interval '1 day', 'mp-inv-1'),
  ('6b300000-0000-4000-8000-000000000002', '6b100000-0000-4000-8000-000000000002', 'subscription_annual', 'mp-year', 99900, 'test', 'failed',  now() + interval '1 day', 'mp-inv-2'),
  ('6b300000-0000-4000-8000-000000000003', '6b100000-0000-4000-8000-000000000003', 'subscription_annual', 'mp-year', 99900, 'test', 'pending', now() + interval '1 day', 'mp-inv-3'),
  ('6b300000-0000-4000-8000-000000000004', '6b100000-0000-4000-8000-000000000004', 'lifetime_license',    'mp-year', 99900, 'test', 'pending', now() + interval '1 day', 'mp-inv-4'),
  ('6b300000-0000-4000-8000-000000000005', '6b100000-0000-4000-8000-000000000004', 'subscription_annual', 'mp-year', 99900, 'test', 'pending', now() + interval '1 day', 'mp-inv-5');
SET session_replication_role = DEFAULT;
CREATE TEMP TABLE before_end AS SELECT id, subscription_end_date AS d FROM public.tenants WHERE id::text LIKE '6b100000%';

-- Wrong money gives nothing.
SELECT is(public.apply_billing_payment('6b300000-0000-4000-8000-000000000001', 'mp-pay-1', 100, 'SAR') ->> 'reason', 'amount_mismatch', 'another amount is refused');
SELECT is(public.apply_billing_payment('6b300000-0000-4000-8000-000000000001', 'mp-pay-1', 99900, 'USD') ->> 'reason', 'amount_mismatch', 'another currency is refused');
SELECT is((SELECT count(*)::int FROM public.saas_subscription_payments WHERE tenant_id = '6b100000-0000-4000-8000-000000000001'), 0, 'no receipt for it');
SELECT is((SELECT status FROM public.billing_payments WHERE id = '6b300000-0000-4000-8000-000000000001'), 'pending', 'and the link stays open');

-- One payment, six events.
SELECT is(public.apply_billing_payment('6b300000-0000-4000-8000-000000000001', 'mp-pay-1', 99900, 'SAR', 'mada') ->> 'applied', 'true', 'the first event applies');
SELECT is((SELECT count(*)::int FROM generate_series(1, 5) g WHERE public.apply_billing_payment('6b300000-0000-4000-8000-000000000001', 'mp-pay-1', 99900, 'SAR', 'mada') ->> 'reason' = 'already_applied'), 5, 'five repeats do nothing');
SELECT is((SELECT t.subscription_end_date FROM public.tenants t WHERE t.id = '6b100000-0000-4000-8000-000000000001'), (SELECT d + interval '1 year' FROM before_end WHERE id = '6b100000-0000-4000-8000-000000000001'), 'one year, on top of the days left');
SELECT is((SELECT count(*)::int FROM public.saas_subscription_payments WHERE billing_payment_id = '6b300000-0000-4000-8000-000000000001'), 1, 'one receipt');
SELECT is((SELECT amount || '/' || payment_method || '/' || reference FROM public.saas_subscription_payments WHERE billing_payment_id = '6b300000-0000-4000-8000-000000000001')::text, (99900 / 100.0) || '/online/mp-pay-1', 'the receipt has the riyals, the way and Moyasar''s number');
SELECT is((SELECT status || '/' || method FROM public.billing_payments WHERE id = '6b300000-0000-4000-8000-000000000001'), 'paid/mada', 'the link is paid');

-- A payment used before does not pay a second link.
SELECT is(public.apply_billing_payment('6b300000-0000-4000-8000-000000000005', 'mp-pay-1', 99900, 'SAR') ->> 'reason', 'payment_already_used', 'one payment pays one link');

-- A failed attempt, then paid: the locked shop opens, the referrer is rewarded once.
SELECT is(public.apply_billing_payment('6b300000-0000-4000-8000-000000000002', 'mp-pay-2', 99900, 'SAR') ->> 'applied', 'true', 'a failed link can be paid after');
SELECT is((SELECT subscription_status || '/' || is_trial || '/' || (locked_at IS NULL) || '/' || (purge_at IS NULL) FROM public.tenants WHERE id = '6b100000-0000-4000-8000-000000000002'), 'active/false/true/true', 'the locked shop is open and no longer waiting for deletion');
SELECT ok((SELECT subscription_end_date BETWEEN now() + interval '364 days' AND now() + interval '367 days' FROM public.tenants WHERE id = '6b100000-0000-4000-8000-000000000002'), 'its year starts today');
SELECT is(public.apply_billing_payment('6b300000-0000-4000-8000-000000000002', 'mp-pay-2', 99900, 'SAR') ->> 'reason', 'already_applied', 'the repeat does nothing');
SELECT is((SELECT balance FROM public.referral_wallets WHERE tenant_id = '6b100000-0000-4000-8000-000000000004'), 50::numeric, 'the referral is rewarded once');

-- The platform's switch-off stays.
SELECT is(public.apply_billing_payment('6b300000-0000-4000-8000-000000000003', 'mp-pay-3', 99900, 'SAR') ->> 'applied', 'true', 'a switched-off shop''s payment is recorded');
SELECT is((SELECT status::text FROM public.tenants WHERE id = '6b100000-0000-4000-8000-000000000003'), 'inactive', 'and the shop stays off');

-- What is not built yet is kept as paid, with the reason.
SELECT is(public.apply_billing_payment('6b300000-0000-4000-8000-000000000004', 'mp-pay-4', 99900, 'SAR') ->> 'reason', 'purpose_not_supported', 'a lifetime licence is not given here');
SELECT is((SELECT status || '/' || note || '/' || (applied_at IS NULL) FROM public.billing_payments WHERE id = '6b300000-0000-4000-8000-000000000004'), 'paid/purpose_not_supported/true', 'the platform sees money that gave nothing');

-- One open link for the same thing.
SELECT throws_ok($$INSERT INTO public.billing_payments (tenant_id, purpose, plan_code, amount_halalas, mode, expires_at)
  VALUES ('6b100000-0000-4000-8000-000000000004', 'subscription_annual', 'mp-year', 99900, 'test', now() + interval '1 day')$$, '23505', NULL, 'a second open link is refused');

-- Who reads.
SELECT set_config('request.jwt.claims', '{"sub":"6b000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.billing_payments), 1, 'the owner reads their own links only');
SELECT throws_ok($$UPDATE public.billing_payments SET status = 'paid'$$, '42501', NULL, 'and cannot write them');
SELECT throws_ok($$SELECT public.apply_billing_payment('6b300000-0000-4000-8000-000000000005', 'x', 99900, 'SAR')$$, '42501', NULL, 'or apply one');
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"6b000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.billing_payments), 0, 'the cashier reads none');
RESET ROLE;
UPDATE public.tenants SET subscription_status = 'locked' WHERE id = '6b100000-0000-4000-8000-000000000002';
SELECT set_config('request.jwt.claims', '{"sub":"6b000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.billing_payments), 1, 'the owner of a locked shop reads theirs');
RESET ROLE;

SELECT throws_ok($$SELECT public.app_cron_call('/api/admin/anything')$$, '22023', NULL, 'the timer still calls its own paths only');

SELECT * FROM finish();
ROLLBACK;
