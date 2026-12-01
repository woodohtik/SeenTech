-- After pushing 20270201000000_style_groups.sql
-- (seen-splash-pickers-style-groups-google-signup-task.md, phase 4: a shop
-- hides a whole tailoring group) to production.
-- Read-only, numbers and booleans only. Every boolean should be true;
-- hidden_groups should be 0 (no shop has hidden anything yet) and
-- anon_definer_functions unchanged (7).
select
  to_regclass('public.tenant_style_groups') is not null                                                  as table_exists,
  (select relrowsecurity and relforcerowsecurity from pg_class
    where oid = 'public.tenant_style_groups'::regclass)                                                  as rls_forced,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'tenant_style_groups') = 4                               as four_policies,
  (select bool_and(coalesce(qual, '') || coalesce(with_check, '') like '%app_current_tenant_id()%')
    from pg_policies where schemaname = 'public' and tablename = 'tenant_style_groups')                  as every_policy_per_shop,
  -- anon holds the project's default table grants, as on tenant_style_options;
  -- what keeps it out is the row security above: every policy needs a shop.
  has_table_privilege('anon', 'public.tenant_style_groups', 'select')
    = has_table_privilege('anon', 'public.tenant_style_options', 'select')                               as anon_grants_as_options,
  has_table_privilege('authenticated', 'public.tenant_style_groups', 'select, insert, update, delete')   as open_to_signed_in,
  exists (select 1 from pg_trigger where tgname = 'trg_tenant_style_groups_updated_at')                  as updated_at_trigger,
  (select count(*) from public.tenant_style_groups where hidden)                                         as hidden_groups,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE'))     as anon_definer_functions;
