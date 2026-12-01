-- Rollback of 20270131000001_referral_shop_names.sql: the two name functions go.
DROP FUNCTION IF EXISTS public.my_referral_shop_names();
DROP FUNCTION IF EXISTS public.my_partner_referral_shop_names();
