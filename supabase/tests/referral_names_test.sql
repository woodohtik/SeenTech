-- seen-referral-program-fix-unify-task.md, question 4: the referrer sees the
-- trade name of the shops they referred -- the name only, their own
-- referrals only; tenants gets no new policy.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/referral_names_test.sql
BEGIN;
SELECT plan(6);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('ad200000-0000-4000-8000-0000000000a1', 'rn-owner@example.invalid'),
  ('ad200000-0000-4000-8000-0000000000a9', 'rn-other@example.invalid'),
  ('ad200000-0000-4000-8000-0000000000b1', 'rn-partner@example.invalid');
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ad300000-0000-4000-8000-000000000001', 'Referrer', 'rn-owner@example.invalid', '0500015001', 'active', true, 'mens_tailoring'),
  ('ad300000-0000-4000-8000-000000000002', 'محل الضيف', 'guest@example.invalid', '0500015002', 'active', true, 'mens_tailoring'),
  ('ad300000-0000-4000-8000-000000000003', 'محل الشريك', 'guest3@example.invalid', '0500015003', 'active', true, 'mens_tailoring'),
  ('ad300000-0000-4000-8000-000000000009', 'Other', 'rn-other@example.invalid', '0500015009', 'active', true, 'mens_tailoring');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('ad400000-0000-4000-8000-000000000001', 'ad300000-0000-4000-8000-000000000001', 'ad200000-0000-4000-8000-0000000000a1', 'O', 'rn-owner@example.invalid', 'owner', 'active'),
  ('ad400000-0000-4000-8000-000000000009', 'ad300000-0000-4000-8000-000000000009', 'ad200000-0000-4000-8000-0000000000a9', 'X', 'rn-other@example.invalid', 'owner', 'active');
INSERT INTO public.referral_partners (id, uid, name, email, phone, referral_code, status) VALUES
  ('ad500000-0000-4000-8000-0000000000b1', 'ad200000-0000-4000-8000-0000000000b1', 'P', 'rn-partner@example.invalid', '0500015101', 'PCCCCC1', 'active');
INSERT INTO public.referrals (referrer_tenant_id, referred_tenant_id, reward_amount, status, qualified_until) VALUES
  ('ad300000-0000-4000-8000-000000000001', 'ad300000-0000-4000-8000-000000000002', 300, 'pending', now() + interval '30 days');
INSERT INTO public.partner_referrals (partner_id, referred_tenant_id, reward_amount, status, qualified_until) VALUES
  ('ad500000-0000-4000-8000-0000000000b1', 'ad300000-0000-4000-8000-000000000003', 300, 'pending', now() + interval '30 days');
SET session_replication_role = DEFAULT;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad200000-0000-4000-8000-0000000000a1"}';
SELECT is((SELECT shop_name FROM public.my_referral_shop_names() WHERE referred_tenant_id = 'ad300000-0000-4000-8000-000000000002'), 'محل الضيف',
  'the referrer sees the name of the shop they referred');
SELECT is((SELECT count(*) FROM public.my_referral_shop_names()), 1::bigint, 'only their own referrals');
SELECT is(pg_get_function_result('public.my_referral_shop_names()'::regprocedure), 'TABLE(referred_tenant_id uuid, shop_name text)',
  'the name and nothing else (no phone, no email)');

SET LOCAL request.jwt.claims = '{"sub":"ad200000-0000-4000-8000-0000000000a9"}';
SELECT is((SELECT count(*) FROM public.my_referral_shop_names()), 0::bigint, 'another shop sees none of them');

SET LOCAL request.jwt.claims = '{"sub":"ad200000-0000-4000-8000-0000000000b1"}';
SELECT is((SELECT shop_name FROM public.my_partner_referral_shop_names() WHERE referred_tenant_id = 'ad300000-0000-4000-8000-000000000003'), 'محل الشريك',
  'the partner sees the name of the shop they referred');
SET LOCAL request.jwt.claims = '{"sub":"ad200000-0000-4000-8000-0000000000a9"}';
SELECT is((SELECT count(*) FROM public.my_partner_referral_shop_names()), 0::bigint, 'someone who is not that partner sees none');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
