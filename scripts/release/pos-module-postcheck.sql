-- seen-remove-pos-mens-tailoring-task.md, phase 5: after 20270218000000 (the owner's option)
-- and 20270218000001 (the lock for men's shops) reach a database. Read only. No shop name.
-- Expected: starts_mens_without_pos true, starts_fabric_with_pos true, starts_womens_with_pos true,
-- option_security_definer true, anon_can_set false, authenticated_can_set true,
-- shop_can_run_lock false, shop_can_run_revert false, backup_rls true, shop_can_read_backup false,
-- onboarding_sets_start true, activity_change_sets_start true,
-- other_activity_in_backup 0, other_activity_without_pos 0, locked_but_sold_in_90_days 0,
-- kept_but_did_not_sell 0, mens_shops_without_explicit_modules 0, money_functions_reading_modules 0,
-- migrations_recorded 2.
-- For the founder to read, not fixed: mens_shops, mens_with_pos, mens_locked, saved_rows.
select
  public.app_starting_modules('mens_tailoring') = '["orders","inventory","invoicing","customers"]'::jsonb as starts_mens_without_pos,
  public.app_starting_modules('fabric_store') @> '["pos"]'::jsonb as starts_fabric_with_pos,
  public.app_starting_modules('womens_tailoring') @> '["pos"]'::jsonb as starts_womens_with_pos,
  (select prosecdef from pg_proc where oid = to_regprocedure('public.set_pos_module(boolean)')) as option_security_definer,
  has_function_privilege('anon', 'public.set_pos_module(boolean)', 'execute') as anon_can_set,
  has_function_privilege('authenticated', 'public.set_pos_module(boolean)', 'execute') as authenticated_can_set,
  has_function_privilege('authenticated', 'public.app_pos_module_lock_apply()', 'execute') as shop_can_run_lock,
  has_function_privilege('authenticated', 'public.app_pos_module_lock_revert()', 'execute') as shop_can_run_revert,
  (select relrowsecurity from pg_class where oid = 'public.pos_module_backup'::regclass) as backup_rls,
  has_table_privilege('authenticated', 'public.pos_module_backup', 'select') as shop_can_read_backup,
  position('app_apply_starting_modules' in pg_get_functiondef(
    (select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'complete_onboarding' limit 1))) > 0 as onboarding_sets_start,
  position('app_starting_modules' in pg_get_functiondef('public.admin_change_tenant_vertical(uuid, text)'::regprocedure)) > 0 as activity_change_sets_start,
  (select count(*) from public.pos_module_backup b join public.tenants t on t.id = b.tenant_id where t.vertical <> 'mens_tailoring') as other_activity_in_backup,
  (select count(*) from public.tenants t where t.vertical <> 'mens_tailoring' and not t.enabled_modules ? 'pos') as other_activity_without_pos,
  (select count(*) from public.pos_module_backup b where not b.kept_pos and exists (
     select 1 from public.orders o where o.tenant_id = b.tenant_id and o.kind = 'pos_sale'
        and o.created_at >= b.saved_at - interval '90 days' and o.created_at <= b.saved_at)) as locked_but_sold_in_90_days,
  (select count(*) from public.pos_module_backup b where b.kept_pos and not exists (
     select 1 from public.orders o where o.tenant_id = b.tenant_id and o.kind = 'pos_sale'
        and o.created_at >= b.saved_at - interval '90 days' and o.created_at <= b.saved_at)) as kept_but_did_not_sell,
  (select count(*) from public.tenants t where t.vertical = 'mens_tailoring'
      and (jsonb_typeof(t.enabled_modules) <> 'array' or jsonb_array_length(t.enabled_modules) = 0)) as mens_shops_without_explicit_modules,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('create_pos_sale', 'record_order_payment', 'open_shift', 'close_shift', 'process_sales_return', 'create_tailoring_order')
      and p.prosrc like '%enabled_modules%') as money_functions_reading_modules,
  (select count(*) from public.tenants where vertical = 'mens_tailoring') as mens_shops,
  (select count(*) from public.tenants where vertical = 'mens_tailoring' and enabled_modules ? 'pos') as mens_with_pos,
  (select count(*) from public.tenants where vertical = 'mens_tailoring' and not enabled_modules ? 'pos') as mens_locked,
  (select count(*) from public.pos_module_backup) as saved_rows,
  (select count(*) from supabase_migrations.schema_migrations where version in ('20270218000000', '20270218000001')) as migrations_recorded;
