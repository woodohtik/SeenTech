-- seen-referral-program-fix-unify-task.md, phase 2: the partner functions
-- read their settings, nobody is rewarded for their own shop, the reward
-- comes with a recorded payment only, and a balance of exactly the minimum
-- may be withdrawn.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/referral_rules_test.sql
BEGIN;
SELECT plan(17);

SET session_replication_role = replica;
-- The referrer shop R, shops A..E referred; the owner of R also owns E.
INSERT INTO auth.users (id, email) VALUES
  ('ae000000-0000-4000-8000-0000000000a1', 'rr-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000a2', 'ra-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000a3', 'rb-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000a4', 'rc-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000a5', 'rd-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000b1', 'partner-one@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000b2', 'partner-two@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('ae000000-0000-4000-8000-0000000000a1', 'rr-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000a2', 'ra-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000a3', 'rb-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000a4', 'rc-owner@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000a5', 'rd-owner@example.invalid');
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, referral_code, subscription_status) VALUES
  ('af000000-0000-4000-8000-000000000001', 'R', 'rr-owner@example.invalid', 'ae000000-0000-4000-8000-0000000000a1', '0500014001', 'active', true, 'mens_tailoring', 'SAAAAA1', 'active'),
  ('af000000-0000-4000-8000-000000000002', 'A', 'ra-owner@example.invalid', 'ae000000-0000-4000-8000-0000000000a2', '0500014002', 'active', true, 'mens_tailoring', NULL, 'trial'),
  ('af000000-0000-4000-8000-000000000003', 'B', 'rb-owner@example.invalid', 'ae000000-0000-4000-8000-0000000000a3', '0500014003', 'active', true, 'mens_tailoring', NULL, 'trial'),
  ('af000000-0000-4000-8000-000000000004', 'C', 'rc-owner@example.invalid', 'ae000000-0000-4000-8000-0000000000a4', '0500014004', 'active', true, 'mens_tailoring', NULL, 'trial'),
  ('af000000-0000-4000-8000-000000000005', 'D', 'partner-two@example.invalid', 'ae000000-0000-4000-8000-0000000000a5', '0500014005', 'active', true, 'mens_tailoring', NULL, 'trial'),
  ('af000000-0000-4000-8000-000000000006', 'E', 'rr-owner@example.invalid', 'ae000000-0000-4000-8000-0000000000a1', '0500014006', 'active', true, 'mens_tailoring', NULL, 'trial');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('a0000000-0000-4000-8000-0000000000c2', 'af000000-0000-4000-8000-000000000002', 'ae000000-0000-4000-8000-0000000000a2', 'A', 'ra-owner@example.invalid', 'owner', 'active'),
  ('a0000000-0000-4000-8000-0000000000c3', 'af000000-0000-4000-8000-000000000003', 'ae000000-0000-4000-8000-0000000000a3', 'B', 'rb-owner@example.invalid', 'owner', 'active'),
  ('a0000000-0000-4000-8000-0000000000c4', 'af000000-0000-4000-8000-000000000004', 'ae000000-0000-4000-8000-0000000000a4', 'C', 'rc-owner@example.invalid', 'owner', 'active'),
  ('a0000000-0000-4000-8000-0000000000c5', 'af000000-0000-4000-8000-000000000005', 'ae000000-0000-4000-8000-0000000000a5', 'D', 'partner-two@example.invalid', 'owner', 'active');
INSERT INTO public.referral_partners (id, uid, name, email, phone, referral_code, status) VALUES
  ('b0000000-0000-4000-8000-0000000000b1', 'ae000000-0000-4000-8000-0000000000b1', 'Partner One', 'partner-one@example.invalid', '0500014101', 'PBBBBB1', 'active'),
  ('b0000000-0000-4000-8000-0000000000b2', 'ae000000-0000-4000-8000-0000000000b2', 'Partner Two', 'partner-two@example.invalid', '0500014102', 'PBBBBB2', 'active');
INSERT INTO public.partner_wallets (partner_id, balance, total_earned) VALUES ('b0000000-0000-4000-8000-0000000000b1', 500, 500);
INSERT INTO public.referral_wallets (tenant_id, balance, total_earned) VALUES ('af000000-0000-4000-8000-000000000001', 1000, 1000);
-- An owner staff row for R, to withdraw.
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('a0000000-0000-4000-8000-0000000000c1', 'af000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-0000000000a1', 'R', 'rr-owner@example.invalid', 'owner', 'active');
DELETE FROM public.saas_settings WHERE key = 'partner_referral_program';
INSERT INTO public.saas_settings (key, value) VALUES ('partner_referral_program', '{"enabled": false, "rewardPerReferral": 450, "minWithdrawal": 500}');
SET session_replication_role = DEFAULT;

-- 1. The partner program switched off: nothing recorded.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ae000000-0000-4000-8000-0000000000a2"}';
SELECT public.record_partner_referral('PBBBBB1', 'af000000-0000-4000-8000-000000000002');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.partner_referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000002'), 0::bigint,
  'partner program off: no referral recorded');

-- 2. On, with its own reward: recorded at 450, not the old fixed 300.
UPDATE public.saas_settings SET value = '{"enabled": true, "rewardPerReferral": 450, "minWithdrawal": 500}' WHERE key = 'partner_referral_program';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ae000000-0000-4000-8000-0000000000a2"}';
SELECT public.record_partner_referral('PBBBBB1', 'af000000-0000-4000-8000-000000000002');
SELECT public.record_partner_referral('PBBBBB1', 'af000000-0000-4000-8000-000000000002');
RESET ROLE;
SELECT is((SELECT reward_amount FROM public.partner_referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000002'), 450.00,
  'the partner reward comes from the settings');
SELECT is((SELECT count(*) FROM public.partner_referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000002'), 1::bigint,
  'asked twice, recorded once');

-- 3. A partner opening a shop with their own email: no referral.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ae000000-0000-4000-8000-0000000000a5"}';
SELECT public.record_partner_referral('PBBBBB2', 'af000000-0000-4000-8000-000000000005');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.partner_referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000005'), 0::bigint,
  'no partner reward for a shop with the partner''s own email');

-- 4. A shop owner referring another shop of their own: no referral.
-- (The owner signed in to E: their staff row is set there, triggers aside.)
SET session_replication_role = replica;
UPDATE public.staff SET tenant_id = 'af000000-0000-4000-8000-000000000006' WHERE id = 'a0000000-0000-4000-8000-0000000000c1';
SET session_replication_role = DEFAULT;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ae000000-0000-4000-8000-0000000000a1"}';
SELECT public.record_referral('SAAAAA1', 'af000000-0000-4000-8000-000000000006');
RESET ROLE;
SET session_replication_role = replica;
UPDATE public.staff SET tenant_id = 'af000000-0000-4000-8000-000000000001' WHERE id = 'a0000000-0000-4000-8000-0000000000c1';
SET session_replication_role = DEFAULT;
SELECT is((SELECT count(*) FROM public.referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000006'), 0::bigint,
  'no shop reward for the referrer''s own other shop');

-- 5. Shop B referred by R; C referred by partner one first, then by R.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ae000000-0000-4000-8000-0000000000a3"}';
SELECT public.record_referral('SAAAAA1', 'af000000-0000-4000-8000-000000000003');
SET LOCAL request.jwt.claims = '{"sub":"ae000000-0000-4000-8000-0000000000a4"}';
SELECT public.record_partner_referral('PBBBBB1', 'af000000-0000-4000-8000-000000000004');
SELECT public.record_referral('SAAAAA1', 'af000000-0000-4000-8000-000000000004');
RESET ROLE;
-- Backdate C's shop referral after the partner's (the earlier one wins).
UPDATE public.referrals SET created_at = now() + interval '1 second' WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000004';

-- 6. Activated by hand with no payment: no reward yet.
UPDATE public.tenants SET subscription_status = 'active' WHERE id = 'af000000-0000-4000-8000-000000000003';
SELECT is((SELECT status FROM public.referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000003'), 'pending',
  'activated without a payment: still pending');
SELECT is((SELECT balance FROM public.referral_wallets WHERE tenant_id = 'af000000-0000-4000-8000-000000000001'), 1000.00,
  'and nothing added to the wallet');

-- 7. A free activation recorded at 0: still nothing.
INSERT INTO public.saas_subscription_payments (tenant_id, amount) VALUES ('af000000-0000-4000-8000-000000000003', 0);
SELECT is((SELECT status FROM public.referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000003'), 'pending',
  'a payment of 0: still pending');

-- 8. The first real payment: credited.
INSERT INTO public.saas_subscription_payments (tenant_id, amount) VALUES ('af000000-0000-4000-8000-000000000003', 1200);
SELECT is((SELECT status FROM public.referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000003'), 'credited',
  'the first payment credits the referral');
SELECT is((SELECT balance FROM public.referral_wallets WHERE tenant_id = 'af000000-0000-4000-8000-000000000001'), 1300.00,
  'and adds its reward to the wallet');

-- 9. Shop and partner on the same shop: the earlier (the partner) wins.
UPDATE public.tenants SET subscription_status = 'active' WHERE id = 'af000000-0000-4000-8000-000000000004';
INSERT INTO public.saas_subscription_payments (tenant_id, amount) VALUES ('af000000-0000-4000-8000-000000000004', 1200);
SELECT is((SELECT status FROM public.partner_referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000004'), 'credited',
  'the partner, who came first, is credited');
SELECT is((SELECT status FROM public.referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000004'), 'expired',
  'the shop that came second is not');

-- 10. Past the 30 days: expired at the payment.
UPDATE public.partner_referrals SET qualified_until = now() - interval '1 day' WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000002';
UPDATE public.tenants SET subscription_status = 'active' WHERE id = 'af000000-0000-4000-8000-000000000002';
INSERT INTO public.saas_subscription_payments (tenant_id, amount) VALUES ('af000000-0000-4000-8000-000000000002', 1200);
SELECT is((SELECT status FROM public.partner_referrals WHERE referred_tenant_id = 'af000000-0000-4000-8000-000000000002'), 'expired',
  'a payment after the 30 days: expired');

-- 11. Withdrawals: exactly the minimum may be withdrawn, below it not.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ae000000-0000-4000-8000-0000000000b1"}';
SELECT throws_ok($$ SELECT public.request_partner_withdrawal('b0000000-0000-4000-8000-0000000000b1', 499, 'SA0380000000608010167519', 'Partner One') $$,
  NULL, NULL, 'partner: under its minimum (500, from the settings) refused');
-- The partner's wallet now holds 500 + 450 (C credited above).
SELECT lives_ok($$ SELECT public.request_partner_withdrawal('b0000000-0000-4000-8000-0000000000b1', 500, 'SA0380000000608010167519', 'Partner One') $$,
  'partner: exactly the minimum may be withdrawn');
RESET ROLE;
UPDATE public.referral_wallets SET balance = 1000 WHERE tenant_id = 'af000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ae000000-0000-4000-8000-0000000000a1"}';
SELECT lives_ok($$ SELECT public.request_withdrawal('af000000-0000-4000-8000-000000000001', 1000, 'SA0380000000608010167519', 'R') $$,
  'shop: a balance of exactly 1000 may be withdrawn');
RESET ROLE;
SELECT is((SELECT balance FROM public.referral_wallets WHERE tenant_id = 'af000000-0000-4000-8000-000000000001'), 0.00,
  'and leaves the wallet at 0 until it is paid or refused');

SELECT * FROM finish();
ROLLBACK;
