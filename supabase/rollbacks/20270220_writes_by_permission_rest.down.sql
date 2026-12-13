-- Rollback of 20270220000000_writes_by_permission_rest.sql: the policies as
-- they were (any employee of the shop), read from staging's pg_policies on
-- 10 December 2026 before the migration.

CREATE POLICY payments_tenant_insert ON public.payments FOR INSERT
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS inventory_variants_tenant_insert ON public.inventory_variants;
CREATE POLICY inventory_variants_tenant_insert ON public.inventory_variants FOR INSERT
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS inventory_variants_tenant_update ON public.inventory_variants;
CREATE POLICY inventory_variants_tenant_update ON public.inventory_variants FOR UPDATE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS inventory_variants_tenant_delete ON public.inventory_variants;
CREATE POLICY inventory_variants_tenant_delete ON public.inventory_variants FOR DELETE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS stock_ledger_tenant_insert ON public.stock_ledger;
CREATE POLICY stock_ledger_tenant_insert ON public.stock_ledger FOR INSERT
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS inventory_reconciliations_tenant_insert ON public.inventory_reconciliations;
CREATE POLICY inventory_reconciliations_tenant_insert ON public.inventory_reconciliations FOR INSERT
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS inventory_reconciliations_tenant_update ON public.inventory_reconciliations;
CREATE POLICY inventory_reconciliations_tenant_update ON public.inventory_reconciliations FOR UPDATE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS inventory_reconciliations_tenant_delete ON public.inventory_reconciliations;
CREATE POLICY inventory_reconciliations_tenant_delete ON public.inventory_reconciliations FOR DELETE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS purchase_returns_tenant_insert ON public.purchase_returns;
CREATE POLICY purchase_returns_tenant_insert ON public.purchase_returns FOR INSERT
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS purchase_returns_tenant_update ON public.purchase_returns;
CREATE POLICY purchase_returns_tenant_update ON public.purchase_returns FOR UPDATE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS purchase_returns_tenant_delete ON public.purchase_returns;
CREATE POLICY purchase_returns_tenant_delete ON public.purchase_returns FOR DELETE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS purchase_return_items_tenant_insert ON public.purchase_return_items;
CREATE POLICY purchase_return_items_tenant_insert ON public.purchase_return_items FOR INSERT
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS purchase_return_items_tenant_update ON public.purchase_return_items;
CREATE POLICY purchase_return_items_tenant_update ON public.purchase_return_items FOR UPDATE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS purchase_return_items_tenant_delete ON public.purchase_return_items;
CREATE POLICY purchase_return_items_tenant_delete ON public.purchase_return_items FOR DELETE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS order_history_tenant_insert ON public.order_history;
CREATE POLICY order_history_tenant_insert ON public.order_history FOR INSERT
  WITH CHECK (app_is_super_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS branch_inventory_tenant_delete ON public.branch_inventory;
CREATE POLICY branch_inventory_tenant_delete ON public.branch_inventory FOR DELETE
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
