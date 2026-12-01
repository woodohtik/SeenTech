-- seen-referral-program-fix-unify-task.md, question 4: the referrer sees the
-- trade name of each shop that signed up from their link -- the name only
-- (no phone, no email), their own referrals only. Through these two
-- SECURITY DEFINER functions; public.tenants gets no new RLS policy.
--
-- Test: supabase/tests/referral_names_test.sql
-- Rollback: supabase/rollbacks/20270131_referral_shop_names.down.sql

CREATE OR REPLACE FUNCTION public.my_referral_shop_names()
 RETURNS TABLE(referred_tenant_id uuid, shop_name text)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT r.referred_tenant_id, t.name
    FROM public.referrals r
    JOIN public.tenants t ON t.id = r.referred_tenant_id
   WHERE r.referrer_tenant_id = public.app_current_tenant_id();
$function$;

CREATE OR REPLACE FUNCTION public.my_partner_referral_shop_names()
 RETURNS TABLE(referred_tenant_id uuid, shop_name text)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT pr.referred_tenant_id, t.name
    FROM public.partner_referrals pr
    JOIN public.referral_partners p ON p.id = pr.partner_id
    JOIN public.tenants t ON t.id = pr.referred_tenant_id
   WHERE p.uid = auth.uid();
$function$;

REVOKE ALL ON FUNCTION public.my_referral_shop_names() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_partner_referral_shop_names() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_referral_shop_names() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_partner_referral_shop_names() TO authenticated;
