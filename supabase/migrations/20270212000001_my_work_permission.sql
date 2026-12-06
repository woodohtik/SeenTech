-- seen-reports-by-role-study.md, phase 4: «شغلي» (/my-work) is a permission
-- of its own, orders.my_work -- on for the tailor (and the owner, who has
-- every key and often sews), off for the other built-in roles; the owner can give it to anyone (a cashier who cuts). The
-- menu and the route follow the permission (ف5). src/shared/permissionsMatrix.json;
-- its block regenerated in 20270101000000 for a fresh database, this for an
-- existing one. A role's own list without the key falls back to these.
--
-- Test: supabase/tests/my_work_permission_test.sql
-- Rollback: supabase/rollbacks/20270212_my_work_permission.down.sql
INSERT INTO public.role_default_permissions (role_key, permission_key, allowed) VALUES
  ('owner', 'orders.my_work', true),
  ('admin', 'orders.my_work', false),
  ('manager', 'orders.my_work', false),
  ('branch_manager', 'orders.my_work', false),
  ('accountant', 'orders.my_work', false),
  ('warehouse_manager', 'orders.my_work', false),
  ('cashier', 'orders.my_work', false),
  ('tailor', 'orders.my_work', true)
ON CONFLICT (role_key, permission_key) DO UPDATE SET allowed = EXCLUDED.allowed;
