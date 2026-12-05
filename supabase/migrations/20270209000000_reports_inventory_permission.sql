-- seen-reports-by-role-study.md, ف4 (Q9): «تقارير المخزون والموردين» -- the
-- stock and suppliers tabs of the reports without the rest. On for owner,
-- admin, managers, the accountant and the warehouse keeper; off for the
-- cashier and the tailor (src/shared/permissionsMatrix.json, its block
-- regenerated in 20270101000000 for a fresh database; this adds the rows to
-- an existing one). A role's own list without the key falls back to these
-- defaults (app_effective_permissions), so nothing else changes. The data
-- behind those tabs (inventory_items, suppliers, purchase_orders) keeps its
-- own row security: the warehouse keeper already reads it in its pages.
--
-- Test: supabase/tests/reports_inventory_permission_test.sql
-- Rollback: supabase/rollbacks/20270209_reports_inventory_permission.down.sql
INSERT INTO public.role_default_permissions (role_key, permission_key, allowed) VALUES
  ('owner', 'reports.inventory', true),
  ('admin', 'reports.inventory', true),
  ('manager', 'reports.inventory', true),
  ('branch_manager', 'reports.inventory', true),
  ('accountant', 'reports.inventory', true),
  ('warehouse_manager', 'reports.inventory', true),
  ('cashier', 'reports.inventory', false),
  ('tailor', 'reports.inventory', false)
ON CONFLICT (role_key, permission_key) DO UPDATE SET allowed = EXCLUDED.allowed;
