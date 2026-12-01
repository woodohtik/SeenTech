-- seen-referral-program-fix-unify-task.md, phase 5: the money path end to
-- end in the database, for a shop and a partner -- a request takes the
-- balance at once, a refusal puts it back, a second request is paid.
-- (Processing needs a platform admin, whom the golden fixtures do not have.)
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/referral_withdrawals_test.sql
BEGIN;
SELECT plan(10);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('ad600000-0000-4000-8000-0000000000a1', 'rw-owner@example.invalid'),
  ('ad600000-0000-4000-8000-0000000000b1', 'rw-partner@example.invalid'),
  ('ad600000-0000-4000-8000-0000000000f1', 'rw-admin@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('ad600000-0000-4000-8000-0000000000a1', 'rw-owner@example.invalid'),
  ('ad600000-0000-4000-8000-0000000000f1', 'rw-admin@example.invalid');
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('ad600000-0000-4000-8000-0000000000f1', 'Admin', 'rw-admin@example.invalid', 'super_admin', true, false);
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical) VALUES
  ('ad700000-0000-4000-8000-000000000001', 'RW', 'rw-owner@example.invalid', 'ad600000-0000-4000-8000-0000000000a1', '0500016001', 'active', true, 'mens_tailoring');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('ad800000-0000-4000-8000-000000000001', 'ad700000-0000-4000-8000-000000000001', 'ad600000-0000-4000-8000-0000000000a1', 'O', 'rw-owner@example.invalid', 'owner', 'active');
INSERT INTO public.referral_partners (id, uid, name, email, phone, referral_code, status) VALUES
  ('ad900000-0000-4000-8000-0000000000b1', 'ad600000-0000-4000-8000-0000000000b1', 'P', 'rw-partner@example.invalid', '0500016101', 'PDDDDD1', 'active');
INSERT INTO public.referral_wallets (tenant_id, balance, total_earned) VALUES ('ad700000-0000-4000-8000-000000000001', 1500, 1500);
INSERT INTO public.partner_wallets (partner_id, balance, total_earned) VALUES ('ad900000-0000-4000-8000-0000000000b1', 1200, 1200);
DELETE FROM public.saas_settings WHERE key IN ('referral_program', 'partner_referral_program');
SET session_replication_role = DEFAULT;

-- The shop: request 1000, refused, back to 1500; request 1500, paid.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000a1"}';
SELECT public.request_withdrawal('ad700000-0000-4000-8000-000000000001', 1000, 'SA0380000000608010167519', 'RW');
RESET ROLE;
SELECT is((SELECT balance FROM public.referral_wallets WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001'), 500.00, 'shop: the request takes the amount at once');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000f1"}';
SELECT public.process_withdrawal((SELECT id FROM public.withdrawal_requests WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001'), false, 'IBAN mismatch');
RESET ROLE;
SELECT is((SELECT balance FROM public.referral_wallets WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001'), 1500.00, 'shop: a refusal puts it back');
SELECT is((SELECT status FROM public.withdrawal_requests WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001'), 'rejected', 'shop: marked rejected');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000a1"}';
SELECT public.request_withdrawal('ad700000-0000-4000-8000-000000000001', 1500, 'SA0380000000608010167519', 'RW');
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000f1"}';
SELECT public.process_withdrawal((SELECT id FROM public.withdrawal_requests WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001' AND status = 'pending'), true, 'paid');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.withdrawal_requests WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001' AND status = 'paid'), 1::bigint, 'shop: the second request is paid');
SELECT is((SELECT balance FROM public.referral_wallets WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001'), 0.00, 'shop: and the wallet stays at 0');

-- The partner: the same path.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000b1"}';
SELECT public.request_partner_withdrawal('ad900000-0000-4000-8000-0000000000b1', 1000, 'SA0380000000608010167519', 'P');
RESET ROLE;
SELECT is((SELECT balance FROM public.partner_wallets WHERE partner_id = 'ad900000-0000-4000-8000-0000000000b1'), 200.00, 'partner: the request takes the amount at once');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000f1"}';
SELECT public.process_partner_withdrawal((SELECT id FROM public.partner_withdrawal_requests WHERE partner_id = 'ad900000-0000-4000-8000-0000000000b1'), false, 'no');
RESET ROLE;
SELECT is((SELECT balance FROM public.partner_wallets WHERE partner_id = 'ad900000-0000-4000-8000-0000000000b1'), 1200.00, 'partner: a refusal puts it back');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000b1"}';
SELECT public.request_partner_withdrawal('ad900000-0000-4000-8000-0000000000b1', 1200, 'SA0380000000608010167519', 'P');
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000f1"}';
SELECT public.process_partner_withdrawal((SELECT id FROM public.partner_withdrawal_requests WHERE partner_id = 'ad900000-0000-4000-8000-0000000000b1' AND status = 'pending'), true, 'paid');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.partner_withdrawal_requests WHERE partner_id = 'ad900000-0000-4000-8000-0000000000b1' AND status = 'paid'), 1::bigint, 'partner: the second request is paid');

-- Nobody else processes: the shop owner may not.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000a1"}';
SELECT throws_ok($$ SELECT public.process_withdrawal(gen_random_uuid(), true, '') $$, NULL, NULL, 'a shop owner cannot process a withdrawal');
SELECT throws_ok($$ SELECT public.process_partner_withdrawal(gen_random_uuid(), true, '') $$, NULL, NULL, 'nor a partner''s');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
