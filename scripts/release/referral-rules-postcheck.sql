-- After pushing 20270131000000-000001 (seen-referral-program-fix-unify-task.md:
-- the partner program reads its settings, no reward for one's own shop, the
-- minimum itself may be withdrawn, the referred shop's name) to production.
-- Read-only. Every value should be true; anon_definer_functions should be
-- unchanged (7): the two name functions are not open to anon.
select
  position('partner_referral_program' in pg_get_functiondef('public.record_partner_referral(text, uuid)'::regprocedure)) > 0 as partner_reads_settings,
  position('minWithdrawal' in pg_get_functiondef('public.request_partner_withdrawal(uuid, numeric, text, text)'::regprocedure)) > 0      as partner_min_from_settings,
  position('v_balance < v_min' in pg_get_functiondef('public.request_withdrawal(uuid, numeric, text, text)'::regprocedure)) > 0      as shop_minimum_withdrawable,
  position('owner_uid = b.owner_uid' in pg_get_functiondef('public.record_referral(text, uuid)'::regprocedure)) > 0                as shop_no_self_referral,
  to_regprocedure('public.my_referral_shop_names()') is not null
    and to_regprocedure('public.my_partner_referral_shop_names()') is not null                                                    as name_functions,
  not has_function_privilege('anon', 'public.my_referral_shop_names()', 'execute')
    and not has_function_privilege('anon', 'public.my_partner_referral_shop_names()', 'execute')
    and has_function_privilege('authenticated', 'public.my_referral_shop_names()', 'execute')                                     as names_for_signed_in_only,
  exists (select 1 from pg_trigger where tgname = 'saas_subscription_payments_confirm_referral')
    and not exists (select 1 from pg_trigger where tgname = 'tenants_confirm_referral')                                           as reward_follows_payment,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE'))                             as anon_definer_functions;
