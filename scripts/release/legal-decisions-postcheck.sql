-- seen-legal-final-decisions-2026-12-07.md, phase 2: after 20270217000000 to 20270217000003
-- reach a database (one with pg_cron: staging, production). Read only. No shop name.
-- Expected: retention_runs_rls true, shop_can_run_retention false, retention_job_scheduled 1,
-- purge_job_scheduled 0, purge_function_gone true, due_list_is_platform_only true,
-- deletion_is_platform_only true, deletion_asks_the_name true, subscription_archive_rls true,
-- optin_events_rls true, optin_security_definer true, anon_can_opt_in false,
-- optin_refuses_pin_of_another true, partner_legal_columns 3, anon_can_accept_partner_terms false,
-- migrations_recorded 4.
select
  (select relrowsecurity from pg_class where oid = 'public.trial_identities_retention_runs'::regclass) as retention_runs_rls,
  has_function_privilege('authenticated', 'public.trial_identities_retention_sweep()', 'execute') as shop_can_run_retention,
  (select count(*) from cron.job where jobname = 'seen_trial_identities_retention_sweep') as retention_job_scheduled,
  (select count(*) from cron.job where jobname = 'seen_trial_purge') as purge_job_scheduled,
  to_regprocedure('public.trial_purge_sweep()') is null as purge_function_gone,
  position('app_is_super_admin' in pg_get_functiondef('public.admin_shops_due_deletion()'::regprocedure)) > 0 as due_list_is_platform_only,
  position('app_is_super_admin' in pg_get_functiondef('public.permanently_delete_tenant(uuid, text)'::regprocedure)) > 0 as deletion_is_platform_only,
  position('p_confirm_name' in pg_get_functiondef('public.permanently_delete_tenant(uuid, text)'::regprocedure)) > 0 as deletion_asks_the_name,
  (select relrowsecurity from pg_class where oid = 'public.subscription_record_archive'::regclass) as subscription_archive_rls,
  (select relrowsecurity from pg_class where oid = 'public.assistant_opt_in_events'::regclass) as optin_events_rls,
  (select prosecdef from pg_proc where oid = to_regprocedure('public.set_assistant_opt_in(boolean)')) as optin_security_definer,
  has_function_privilege('anon', 'public.set_assistant_opt_in(boolean)', 'execute') as anon_can_opt_in,
  position('app_acting_staff_id' in pg_get_functiondef('public.set_assistant_opt_in(boolean)'::regprocedure)) > 0 as optin_refuses_pin_of_another,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'referral_partners'
      and column_name in ('terms_version', 'privacy_version', 'legal_accepted_at')) as partner_legal_columns,
  has_function_privilege('anon', 'public.accept_partner_legal_terms(text, text)', 'execute') as anon_can_accept_partner_terms,
  (select count(*) from supabase_migrations.schema_migrations
    where version in ('20270217000000', '20270217000001', '20270217000002', '20270217000003')) as migrations_recorded;
