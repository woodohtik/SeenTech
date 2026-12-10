-- seen-permissions-audit-2026-12-10-task.md: after 20270220000000 to 20270220000002 reach a
-- database (staging, production). Read only. No shop name.
-- Expected: payments_insert_policy_gone true, tenant_only_writes_on_audited_tables 0,
-- audited_policies_with_permission 15, purchase_order_needs_permission true,
-- uom_conversion_needs_permission true, override_has_no_role_list true,
-- mark_setup_own_shop_only true, alteration_null_closed true, migrations_recorded 3.
with audited as (
  select p.tablename, p.cmd, p.policyname,
         coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '') as expr
    from pg_policies p
   where p.schemaname = 'public'
     and p.cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
     and (p.tablename in ('inventory_variants', 'inventory_reconciliations', 'purchase_returns', 'purchase_return_items')
          or (p.tablename = 'stock_ledger' and p.cmd = 'INSERT')
          or (p.tablename = 'order_history' and p.cmd = 'INSERT')
          or (p.tablename = 'branch_inventory' and p.cmd = 'DELETE'))
)
select
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'payments'
               and policyname = 'payments_tenant_insert') as payments_insert_policy_gone,
  (select count(*) from audited where expr like '%app_current_tenant_id%' and expr not like '%app_has_permission%')
    as tenant_only_writes_on_audited_tables,
  (select count(*) from audited where expr like '%app_has_permission%') as audited_policies_with_permission,
  position('suppliers.manage' in pg_get_functiondef(p_po.oid)) > 0 as purchase_order_needs_permission,
  position('inventory.edit' in pg_get_functiondef(p_uom.oid)) > 0 as uom_conversion_needs_permission,
  position('app_current_role' in pg_get_functiondef(p_ovr.oid)) = 0 as override_has_no_role_list,
  position('app_is_client_call' in pg_get_functiondef(p_setup.oid)) > 0 as mark_setup_own_shop_only,
  position('coalesce(v_alt.tailor_id = v_staff, false)' in pg_get_functiondef(p_alt.oid)) > 0 as alteration_null_closed,
  (select count(*) from supabase_migrations.schema_migrations
    where version in ('20270220000000', '20270220000001', '20270220000002')) as migrations_recorded
from (select oid from pg_proc where proname = 'create_purchase_order' and pronamespace = 'public'::regnamespace limit 1) p_po,
     (select oid from pg_proc where proname = 'record_uom_conversion' and pronamespace = 'public'::regnamespace limit 1) p_uom,
     (select oid from pg_proc where proname = 'override_design_approval' and pronamespace = 'public'::regnamespace limit 1) p_ovr,
     (select oid from pg_proc where proname = 'mark_setup' and pronamespace = 'public'::regnamespace limit 1) p_setup,
     (select oid from pg_proc where proname = 'finish_order_alteration' and pronamespace = 'public'::regnamespace limit 1) p_alt;
