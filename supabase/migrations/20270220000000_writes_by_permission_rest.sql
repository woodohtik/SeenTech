-- seen-permissions-audit-2026-12-10-task.md, phase 1: the write policies left
-- at "any employee of the shop" since the base schema
-- (20240601000000_track_base_schema.sql, the tenant_tables loop) now ask for
-- the permission the screen asks for, in the shape of
-- 20270112000001_writes_by_permission.sql. Checked by
-- supabase/staging-checks/permissions_audit_2026_12_10_test.sql.
--
-- Q1  payments: no insert from the client at all -- the functions only
--     (record_order_payment, create_pos_sale ...), as tax_invoices
--     (20261114000004). The guard_financial_columns trigger already refuses a
--     direct insert (20261225000000); the policy goes too.
-- Q2  the tables the screens write:
--     inventory_variants         insert / update / delete: inventory.create / edit / delete
--     stock_ledger               insert: inventory.create or inventory.edit
--                                (the opening entry from AddItemModal)
--     inventory_reconciliations  insert / update / delete: inventory.reconcile
--     purchase_returns and their lines: suppliers.manage
--     order_history              insert: orders.update_status or orders.edit
--     branch_inventory           delete: inventory.delete (insert and update
--                                have asked since 20261025010000)
-- Q3  unchanged: notifications and the logs (the writer is the caller), and
--     the reads (shop level, the 21 November decision).
--
-- The functions that write these tables are definer functions owned by
-- postgres, which bypasses row-level security: they are not affected.

-- Q1 ---------------------------------------------------------------------
DROP POLICY IF EXISTS payments_tenant_insert ON public.payments;

-- Q2 ---------------------------------------------------------------------
DROP POLICY IF EXISTS inventory_variants_tenant_insert ON public.inventory_variants;
CREATE POLICY inventory_variants_tenant_insert ON public.inventory_variants FOR INSERT
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.create')));

DROP POLICY IF EXISTS inventory_variants_tenant_update ON public.inventory_variants;
CREATE POLICY inventory_variants_tenant_update ON public.inventory_variants FOR UPDATE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.edit')))
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.edit')));

DROP POLICY IF EXISTS inventory_variants_tenant_delete ON public.inventory_variants;
CREATE POLICY inventory_variants_tenant_delete ON public.inventory_variants FOR DELETE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.delete')));

DROP POLICY IF EXISTS stock_ledger_tenant_insert ON public.stock_ledger;
CREATE POLICY stock_ledger_tenant_insert ON public.stock_ledger FOR INSERT
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id()
              AND (app_has_permission('inventory.create') OR app_has_permission('inventory.edit'))));

DROP POLICY IF EXISTS inventory_reconciliations_tenant_insert ON public.inventory_reconciliations;
CREATE POLICY inventory_reconciliations_tenant_insert ON public.inventory_reconciliations FOR INSERT
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.reconcile')));

DROP POLICY IF EXISTS inventory_reconciliations_tenant_update ON public.inventory_reconciliations;
CREATE POLICY inventory_reconciliations_tenant_update ON public.inventory_reconciliations FOR UPDATE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.reconcile')))
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.reconcile')));

DROP POLICY IF EXISTS inventory_reconciliations_tenant_delete ON public.inventory_reconciliations;
CREATE POLICY inventory_reconciliations_tenant_delete ON public.inventory_reconciliations FOR DELETE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.reconcile')));

DROP POLICY IF EXISTS purchase_returns_tenant_insert ON public.purchase_returns;
CREATE POLICY purchase_returns_tenant_insert ON public.purchase_returns FOR INSERT
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('suppliers.manage')));

DROP POLICY IF EXISTS purchase_returns_tenant_update ON public.purchase_returns;
CREATE POLICY purchase_returns_tenant_update ON public.purchase_returns FOR UPDATE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('suppliers.manage')))
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('suppliers.manage')));

DROP POLICY IF EXISTS purchase_returns_tenant_delete ON public.purchase_returns;
CREATE POLICY purchase_returns_tenant_delete ON public.purchase_returns FOR DELETE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('suppliers.manage')));

DROP POLICY IF EXISTS purchase_return_items_tenant_insert ON public.purchase_return_items;
CREATE POLICY purchase_return_items_tenant_insert ON public.purchase_return_items FOR INSERT
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('suppliers.manage')));

DROP POLICY IF EXISTS purchase_return_items_tenant_update ON public.purchase_return_items;
CREATE POLICY purchase_return_items_tenant_update ON public.purchase_return_items FOR UPDATE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('suppliers.manage')))
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('suppliers.manage')));

DROP POLICY IF EXISTS purchase_return_items_tenant_delete ON public.purchase_return_items;
CREATE POLICY purchase_return_items_tenant_delete ON public.purchase_return_items FOR DELETE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('suppliers.manage')));

DROP POLICY IF EXISTS order_history_tenant_insert ON public.order_history;
CREATE POLICY order_history_tenant_insert ON public.order_history FOR INSERT
  WITH CHECK (app_is_super_admin() OR (tenant_id = app_current_tenant_id()
              AND (app_has_permission('orders.update_status') OR app_has_permission('orders.edit'))));

DROP POLICY IF EXISTS branch_inventory_tenant_delete ON public.branch_inventory;
CREATE POLICY branch_inventory_tenant_delete ON public.branch_inventory FOR DELETE
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.delete')));
