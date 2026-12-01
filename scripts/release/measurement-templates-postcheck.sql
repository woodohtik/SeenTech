-- After pushing 20270130000000-000001 (seen-measurement-templates-task.md:
-- the shop's measurement template and views, its tailoring options, «طقطق»)
-- to production. Read-only.
-- Every value should be true; anon_definer_functions should be unchanged
-- from before the push (7 at the last release): no new function is open to
-- anon, save_public_measurements keeps its grants.
select
  to_regclass('public.tenant_measurement_fields') is not null
    and to_regclass('public.tenant_measurement_settings') is not null
    and to_regclass('public.tenant_style_options') is not null                                                as tables,
  (select bool_and(c.relrowsecurity and c.relforcerowsecurity) from pg_class c
    where c.oid in ('public.tenant_measurement_fields'::regclass, 'public.tenant_measurement_settings'::regclass,
                    'public.tenant_style_options'::regclass))                                                  as rls_forced,
  (select count(*) from pg_policies where schemaname = 'public'
    and tablename in ('tenant_measurement_fields', 'tenant_measurement_settings', 'tenant_style_options')) >= 9 as policies,
  -- Like every shop table (Supabase grants the table, RLS picks the rows): each policy is the shop's own.
  (select bool_and(coalesce(qual, '') || coalesce(with_check, '') like '%app_current_tenant_id%') from pg_policies
    where schemaname = 'public' and tablename in ('tenant_measurement_fields', 'tenant_measurement_settings', 'tenant_style_options')) as policies_per_shop,
  'snaps' = any (enum_range(null::public.closure_type)::text[])                                               as closure_snaps,
  exists (select 1 from pg_trigger where tgname = 'trg_tenant_style_options_limit')
    and exists (select 1 from pg_trigger where tgname like '%tenant_measurement_fields_limit%')               as limit_triggers,
  position('custom' in pg_get_functiondef('public.save_public_measurements(uuid, jsonb)'::regprocedure)) > 0 as public_save_keeps_custom,
  (select count(*) from public.tenant_measurement_fields) = 0
    and (select count(*) from public.tenant_style_options) = 0                                                as no_shop_changed_yet,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE'))         as anon_definer_functions;
