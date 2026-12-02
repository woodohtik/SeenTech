-- After pushing 20270202000000, 20270202000001 and 20270203000000 to production
-- (seen-full-live-audit-2026-12-02-task.md H1, and
-- seen-measurements-default-view-fields-style-on-order-task.md phase 3).
-- Read-only; numbers and booleans only. Every boolean should be true;
-- legacy_id_documents_left 0; anon_definer_functions unchanged (7).
select
  -- H1: the settings document no longer goes into the unique legacy_id
  position('NEW.legacy_id := CASE' in pg_get_functiondef('public.tenants_tax_settings_sync()'::regprocedure)) = 0      as sync_no_longer_writes_legacy_id,
  (select count(*) from public.tenants where legacy_id like '{%' and tax_settings is not null)                           as legacy_id_documents_left,
  (select count(*) from public.tenants_legacy_id_backup)                                                                as legacy_id_backed_up,
  not has_table_privilege('authenticated', 'public.tenants_legacy_id_backup', 'select')                                  as legacy_backup_closed,
  -- the setup screen's one function: the caller's own rights, signed-in only
  to_regprocedure('public.complete_onboarding(jsonb)') is not null                                                      as complete_onboarding_exists,
  not (select prosecdef from pg_proc where oid = 'public.complete_onboarding(jsonb)'::regprocedure)                     as complete_onboarding_invoker,
  not has_function_privilege('anon', 'public.complete_onboarding(jsonb)', 'execute')
    and has_function_privilege('authenticated', 'public.complete_onboarding(jsonb)', 'execute')                         as complete_onboarding_signed_in_only,
  -- the advanced measurements off in shops with their own rows; the backup closed
  (select count(*) from public.tenant_measurement_fields f
     where f.kind = 'builtin' and not f.hidden
       and (f.set_key, f.field_key) in (('thobe','sleeveCuff'),('thobe','sleeveTopWidth'),('thobe','sleeveHem'),('thobe','cuffWidth'),
                                        ('thobe','waist'),('thobe','bottomHem'),('thobe','neckFold'),('womens','underBust'),('womens','backLength'),
                                        ('womens','backWidth'),('womens','bustPointLength'),('womens','sideLength'),('womens','frontWaistLength'))) = 0
                                                                                                                         as advanced_rows_all_hidden,
  (select count(*) from public.tenant_measurement_fields_hidden_backup)                                                 as advanced_rows_turned_off,
  not has_table_privilege('authenticated', 'public.tenant_measurement_fields_hidden_backup', 'select')                  as measurement_backup_closed,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE'))                    as anon_definer_functions;
