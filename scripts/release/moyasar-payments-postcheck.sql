-- seen-moyasar-payments-task.md: after 20270325000000 reaches a database (staging, production). Read only.
-- Expected: every column true, open_to_browser 0, migration_recorded 1.
select
  to_regclass('public.billing_payments') is not null as table_there,
  (select relrowsecurity from pg_class where oid = 'public.billing_payments'::regclass) as rls_on,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'billing_payments' and grantee in ('anon', 'authenticated')
      and not (grantee = 'authenticated' and privilege_type = 'SELECT')) as open_to_browser,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'saas_subscription_payments'
            and column_name = 'billing_payment_id') as ledger_linked,
  has_function_privilege('service_role', 'public.apply_billing_payment(uuid, text, integer, text, text)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.apply_billing_payment(uuid, text, integer, text, text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.apply_billing_payment(uuid, text, integer, text, text)', 'EXECUTE') as server_only,
  position('/api/cron/billing-renewals' in pg_get_functiondef('public.app_cron_call(text)'::regprocedure)) > 0 as timer_path,
  exists (select 1 from cron.job where jobname = 'seen_billing_renewals' and active) as timer_on,
  (select count(*) from supabase_migrations.schema_migrations where version = '20270325000000') as migration_recorded;
