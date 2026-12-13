-- Read only. After `supabase db push` of the 2026-12-13 batch, for the four
-- migrations that have no check of their own:
--   20270224000000_superadmin_audit_fixes       (seen-superadmin-audit-2026-12-10-task.md)
--   20270226000000_invoice_number_start         (seen-quickstart-settings-invoice-numbers-task.md)
--   20270227000000_report_attention_short_over  (seen-readings-design-task.md)
--   20270228000000_invoice_numbering_old_numbers (seen-quickstart-settings-invoice-numbers-task.md)
-- No shop, name or number is read. Expected: every column true, and
-- batch_migrations_recorded = 12 (20270220000000 to 20270228000000).
select
  -- superadmin: the billing helper, the trial extension with a reason, and who may call them
  to_regprocedure('public.app_is_platform_billing()') is not null as billing_helper,
  to_regprocedure('public.admin_extend_trial(uuid,integer,text)') is not null as extend_trial_with_reason,
  not has_function_privilege('anon', 'public.admin_extend_trial(uuid,integer,text)', 'EXECUTE') as anon_cannot_extend_trial,
  exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'subscription_requests'
          and policyname = 'subscription_requests_billing_read') as billing_reads_requests,

  -- invoice numbering: the card's two functions, the helper closed to everyone, old numbers ignored
  to_regprocedure('public.get_invoice_numbering()') is not null as numbering_card_read,
  to_regprocedure('public.set_invoice_number_start(bigint)') is not null as numbering_card_write,
  not has_function_privilege('anon', 'public.set_invoice_number_start(bigint)', 'EXECUTE') as anon_cannot_set_start,
  not has_function_privilege('authenticated', 'public.app_invoice_numbering(uuid)', 'EXECUTE') as helper_not_callable,
  position('999999999' in pg_get_functiondef('public.app_invoice_numbering(uuid)'::regprocedure)) > 0 as old_numbers_ignored,

  -- readings: shortages and overages apart
  position('''short''' in pg_get_functiondef('public.report_attention(date,date,uuid,timestamp with time zone)'::regprocedure)) > 0
    and position('''over''' in pg_get_functiondef('public.report_attention(date,date,uuid,timestamp with time zone)'::regprocedure)) > 0
    as attention_short_and_over,

  (select count(*) from supabase_migrations.schema_migrations
    where version between '20270220000000' and '20270228000000') as batch_migrations_recorded;
