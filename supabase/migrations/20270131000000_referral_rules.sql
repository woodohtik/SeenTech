-- seen-referral-program-fix-unify-task.md, phase 2. Each function is
-- redefined from its snapshot in supabase/schema/functions/.
--
--   * record_partner_referral reads saas_settings['partner_referral_program']
--     (it had a fixed 300 and ignored `enabled`): off records nothing, the
--     reward is rewardPerReferral (300 when unset). A partner gets nothing
--     for a shop that is theirs: the same sign-in, email or phone (the last
--     9 digits).
--   * record_referral: nothing for the referrer's own other shop (the same
--     owner).
--   * request_partner_withdrawal reads minWithdrawal (it had a fixed 1000);
--     both withdrawals accept a balance of exactly the minimum (question 3:
--     "1000 or more", it was "more than 1000").
--   * Question 5 (the reward with a recorded payment only) has been so since
--     20270109000000 (the tenants trigger was dropped; only
--     saas_subscription_payments_confirm_referral credits, and only an
--     amount above 0): kept, and now pinned by the test.
-- Rows already recorded keep their amounts.
--
-- Test: supabase/tests/referral_rules_test.sql
-- Rollback: supabase/rollbacks/20270131_referral_rules.down.sql

CREATE OR REPLACE FUNCTION public.record_partner_referral(p_ref_code text, p_referred_tenant uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_partner  referral_partners%ROWTYPE;
  v_settings jsonb;
  v_reward   numeric;
  v_shop     record;
BEGIN
  IF p_referred_tenant IS DISTINCT FROM app_current_tenant_id() THEN
    RAISE EXCEPTION 'Forbidden: can only record a referral for your own tenant';
  END IF;
  IF p_ref_code IS NULL OR p_ref_code = '' THEN RETURN; END IF;
  -- The program's own settings (the admin's screen writes them).
  SELECT value INTO v_settings FROM public.saas_settings WHERE key = 'partner_referral_program';
  IF v_settings IS NOT NULL AND (v_settings->>'enabled') = 'false' THEN RETURN; END IF;
  v_reward := COALESCE((v_settings->>'rewardPerReferral')::numeric, 300);
  -- شريك معلَّق (status != 'active') لا يُحسَب له إحالات جديدة عبر رابطه.
  SELECT * INTO v_partner FROM referral_partners WHERE referral_code = p_ref_code AND status = 'active';
  IF NOT FOUND THEN RETURN; END IF;
  -- Not for the partner's own shop: the same sign-in, email or phone.
  SELECT t.owner_uid, t.owner_email, t.phone INTO v_shop FROM public.tenants t WHERE t.id = p_referred_tenant;
  IF v_shop.owner_uid IS NOT NULL AND v_shop.owner_uid = v_partner.uid::text THEN RETURN; END IF;
  IF v_partner.email IS NOT NULL AND lower(v_shop.owner_email) = lower(v_partner.email) THEN RETURN; END IF;
  IF v_partner.phone IS NOT NULL AND length(regexp_replace(v_partner.phone, '\D', '', 'g')) >= 9
     AND right(regexp_replace(coalesce(v_shop.phone, ''), '\D', '', 'g'), 9) = right(regexp_replace(v_partner.phone, '\D', '', 'g'), 9) THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM referrals WHERE referred_tenant_id = p_referred_tenant) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM partner_referrals WHERE referred_tenant_id = p_referred_tenant) THEN RETURN; END IF;
  INSERT INTO partner_referrals(partner_id, referred_tenant_id, reward_amount, status, qualified_until)
    VALUES (v_partner.id, p_referred_tenant, v_reward, 'pending', now() + interval '30 days');
END; $function$;

CREATE OR REPLACE FUNCTION public.record_referral(p_ref_code text, p_referred_tenant uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_referrer uuid;
  v_settings jsonb;
  v_reward   numeric;
BEGIN
  IF p_referred_tenant IS DISTINCT FROM app_current_tenant_id() THEN
    RAISE EXCEPTION 'Forbidden: can only record a referral for your own tenant';
  END IF;
  IF p_ref_code IS NULL OR p_ref_code = '' THEN
    RETURN;
  END IF;
  SELECT value INTO v_settings FROM public.saas_settings WHERE key = 'referral_program';
  IF v_settings IS NOT NULL AND (v_settings->>'enabled') = 'false' THEN
    RETURN;
  END IF;
  v_reward := COALESCE((v_settings->>'rewardPerReferral')::numeric, 300);
  SELECT id INTO v_referrer FROM public.tenants WHERE referral_code = p_ref_code;
  IF v_referrer IS NULL OR v_referrer = p_referred_tenant THEN
    RETURN;
  END IF;
  -- Not for the referrer's own other shop (the same owner).
  IF EXISTS (SELECT 1 FROM public.tenants a JOIN public.tenants b ON b.id = p_referred_tenant
              WHERE a.id = v_referrer AND a.owner_uid IS NOT NULL AND a.owner_uid = b.owner_uid) THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.referrals WHERE referred_tenant_id = p_referred_tenant) THEN
    RETURN;
  END IF;
  INSERT INTO public.referrals (referrer_tenant_id, referred_tenant_id, reward_amount, status, qualified_until)
    VALUES (v_referrer, p_referred_tenant, v_reward, 'pending', now() + interval '30 days');
  UPDATE public.tenants SET referred_by = v_referrer WHERE id = p_referred_tenant;
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_partner_withdrawal(p_partner uuid, p_amount numeric, p_iban text, p_beneficiary text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_balance  numeric;
  v_id       uuid;
  v_settings jsonb;
  v_min      numeric;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM referral_partners WHERE id = p_partner AND uid = auth.uid() AND status = 'active') THEN
    RAISE EXCEPTION 'Forbidden: can only withdraw from your own active partner wallet';
  END IF;
  SELECT value INTO v_settings FROM public.saas_settings WHERE key = 'partner_referral_program';
  v_min := COALESCE((v_settings->>'minWithdrawal')::numeric, 1000);
  SELECT balance INTO v_balance FROM partner_wallets WHERE partner_id = p_partner FOR UPDATE;
  -- Question 3: the minimum itself may be withdrawn.
  IF v_balance IS NULL OR v_balance < v_min THEN RAISE EXCEPTION 'الحد الأدنى للسحب % ر.س', v_min; END IF;
  IF p_amount < v_min OR p_amount > v_balance THEN RAISE EXCEPTION 'مبلغ غير صالح'; END IF;
  UPDATE partner_wallets SET balance = balance - p_amount, updated_at = now() WHERE partner_id = p_partner;
  INSERT INTO partner_withdrawal_requests(partner_id, amount, iban, beneficiary, status)
    VALUES (p_partner, p_amount, p_iban, p_beneficiary, 'pending') RETURNING id INTO v_id;
  RETURN v_id;
END; $function$;

CREATE OR REPLACE FUNCTION public.request_withdrawal(p_tenant uuid, p_amount numeric, p_iban text, p_beneficiary text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_balance  numeric;
  v_id       uuid;
  v_settings jsonb;
  v_min      numeric;
BEGIN
  IF p_tenant IS DISTINCT FROM app_current_tenant_id() THEN
    RAISE EXCEPTION 'Forbidden: can only withdraw from your own tenant''s wallet';
  END IF;
  -- S-05: money leaves the shop: the owner, or whoever holds billing.
  IF NOT coalesce(app_has_permission('settings.billing'), false) THEN
    RAISE EXCEPTION 'لا تملك صلاحية سحب رصيد الإحالة' USING ERRCODE = '42501';
  END IF;
  SELECT value INTO v_settings FROM public.saas_settings WHERE key = 'referral_program';
  v_min := COALESCE((v_settings->>'minWithdrawal')::numeric, 1000);
  SELECT balance INTO v_balance FROM public.referral_wallets WHERE tenant_id = p_tenant FOR UPDATE;
  -- Question 3: the minimum itself may be withdrawn.
  IF v_balance IS NULL OR v_balance < v_min THEN
    RAISE EXCEPTION 'الحد الأدنى للسحب % ر.س', v_min;
  END IF;
  IF p_amount < v_min OR p_amount > v_balance THEN
    RAISE EXCEPTION 'مبلغ غير صالح';
  END IF;
  UPDATE public.referral_wallets SET balance = balance - p_amount, updated_at = now() WHERE tenant_id = p_tenant;
  INSERT INTO public.withdrawal_requests (tenant_id, amount, iban, beneficiary, status)
    VALUES (p_tenant, p_amount, p_iban, p_beneficiary, 'pending') RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;
