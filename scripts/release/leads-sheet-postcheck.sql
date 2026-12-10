-- seen-leads-sheet-crm-task.md: after 20270222000000 reaches a database (staging,
-- production). Read only. No name, no phone.
-- Expected: every column true, migration_recorded 1. leads_to_send is how many
-- requests the first daily run (or the first request) will send once the keys are set.
select
  (select count(*) = 3 from information_schema.columns where table_schema = 'public' and table_name = 'leads'
     and column_name in ('synced_at', 'sync_error', 'sheet_row_key')) as sync_columns,
  to_regclass('public.lead_sync_deletes') is not null as delete_log,
  not has_table_privilege('anon', 'public.lead_sync_deletes', 'SELECT') as anon_cannot_read_log,
  not has_table_privilege('authenticated', 'public.lead_sync_deletes', 'SELECT') as staff_cannot_read_log,
  has_table_privilege('service_role', 'public.lead_sync_deletes', 'DELETE') as server_can_clear_log,
  exists (select 1 from pg_trigger where tgrelid = 'public.leads'::regclass and tgname = 'leads_sync_delete' and not tgisinternal) as delete_trigger,
  exists (select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid
          where t.tgrelid = 'public.leads'::regclass and t.tgname = 'leads_set_updated_at' and p.proname = 'leads_set_updated_at_sync') as change_trigger,
  (select count(*) from public.leads where synced_at is null) as leads_to_send,
  (select count(*) from supabase_migrations.schema_migrations where version = '20270222000000') as migration_recorded;
