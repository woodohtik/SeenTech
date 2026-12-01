-- Rollback of 20270131000000_referral_rules.sql: the four functions as they
-- were (their snapshots before it). Rows recorded meanwhile keep their amounts.


-- record_partner_referral(p_ref_code text, p_referred_tenant uuid)
CREATE OR REPLACE FUNCTION public.record_partner_referral(p_ref_code text, p_referred_tenant uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_partner uuid;
BEGIN
  IF p_referred_tenant IS DISTINCT FROM app_current_tenant_id() THEN
    RAISE EXCEPTION 'Forbidden: can only record a referral for your own tenant';
  END IF;
  IF p_ref_code IS NULL OR p_ref_code = '' THEN RETURN; END IF;
  -- شريك معلَّق (status != 'active') لا يُحسَب له إحالات جديدة عبر رابطه.
  SELECT id INTO v_partner FROM referral_partners WHERE referral_code = p_ref_code AND status = 'active';
  IF v_partner IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM referrals WHERE referred_tenant_id = p_referred_tenant) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM partner_referrals WHERE referred_tenant_id = p_referred_tenant) THEN RETURN; END IF;
  INSERT INTO partner_referrals(partner_id, referred_tenant_id, reward_amount, status, qualified_until)
    VALUES (v_partner, p_referred_tenant, 300, 'pending', now() + interval '30 days');
END; $function$;


-- record_referral(p_ref_code text, p_referred_tenant uuid)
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
  IF EXISTS (SELECT 1 FROM public.referrals WHERE referred_tenant_id = p_referred_tenant) THEN
    RETURN;
  END IF;

  INSERT INTO public.referrals (referrer_tenant_id, referred_tenant_id, reward_amount, status, qualified_until)
    VALUES (v_referrer, p_referred_tenant, v_reward, 'pending', now() + interval '30 days');
  UPDATE public.tenants SET referred_by = v_referrer WHERE id = p_referred_tenant;
END;
$function$;


-- request_partner_withdrawal(p_partner uuid, p_amount numeric, p_iban text, p_beneficiary text)
CREATE OR REPLACE FUNCTION public.request_partner_withdrawal(p_partner uuid, p_amount numeric, p_iban text, p_beneficiary text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_balance numeric; v_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM referral_partners WHERE id = p_partner AND uid = auth.uid() AND status = 'active') THEN
    RAISE EXCEPTION 'Forbidden: can only withdraw from your own active partner wallet';
  END IF;
  SELECT balance INTO v_balance FROM partner_wallets WHERE partner_id = p_partner FOR UPDATE;
  IF v_balance IS NULL OR v_balance <= 1000 THEN RAISE EXCEPTION 'الحد الأدنى للسحب أكثر من 1000 ر.س'; END IF;
  IF p_amount <= 1000 OR p_amount > v_balance THEN RAISE EXCEPTION 'مبلغ غير صالح'; END IF;
  UPDATE partner_wallets SET balance = balance - p_amount, updated_at = now() WHERE partner_id = p_partner;
  INSERT INTO partner_withdrawal_requests(partner_id, amount, iban, beneficiary, status)
    VALUES (p_partner, p_amount, p_iban, p_beneficiary, 'pending') RETURNING id INTO v_id;
  RETURN v_id;
END; $function$;


-- request_withdrawal(p_tenant uuid, p_amount numeric, p_iban text, p_beneficiary text)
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
  IF v_balance IS NULL OR v_balance <= v_min THEN
    RAISE EXCEPTION 'الحد الأدنى للسحب أكثر من % ر.س', v_min;
  END IF;
  IF p_amount <= v_min OR p_amount > v_balance THEN
    RAISE EXCEPTION 'مبلغ غير صالح';
  END IF;

  UPDATE public.referral_wallets SET balance = balance - p_amount, updated_at = now() WHERE tenant_id = p_tenant;
  INSERT INTO public.withdrawal_requests (tenant_id, amount, iban, beneficiary, status)
    VALUES (p_tenant, p_amount, p_iban, p_beneficiary, 'pending') RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

