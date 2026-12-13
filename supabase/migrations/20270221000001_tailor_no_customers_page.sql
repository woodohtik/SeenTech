-- seen-role-readings-gaps-task.md, phase 2 (Q4): the tailor works on their own
-- orders and has no «العملاء» page -- every customer of the shop, with phone
-- numbers, was open to them. customers.view is off in the tailor's defaults
-- (src/shared/permissionsMatrix.json; its block regenerated in
-- 20270101000000 for a fresh database, this for an existing one). They still
-- read the customer's name and measurements inside their own order
-- (customers.view_measurements stays). A shop that saved its own tailor role
-- (public.roles), or a person's own override, keeps what it says.
--
-- Test: supabase/tests/tailor_no_customers_page_test.sql
-- Rollback: supabase/rollbacks/20270221_tailor_no_customers_page.down.sql
INSERT INTO public.role_default_permissions (role_key, permission_key, allowed) VALUES
  ('tailor', 'customers.view', false)
ON CONFLICT (role_key, permission_key) DO UPDATE SET allowed = EXCLUDED.allowed;
