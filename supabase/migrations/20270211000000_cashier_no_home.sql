-- seen-reports-by-role-study.md, phase 3 (section 3.4): the cashier has no
-- «الرئيسية». They start on the point of sale (App.tsx sends them there) and
-- read their figures where they work: «ورديتي» in the point of sale and
-- «مكتب الطلبات» on the orders page. dashboard.view is off in the cashier's
-- defaults (src/shared/permissionsMatrix.json; its block regenerated in
-- 20270101000000 for a fresh database, this for an existing one). A custom
-- role or a shop's own setting for the cashier keeps what it says.
--
-- Test: supabase/tests/cashier_no_home_test.sql
-- Rollback: supabase/rollbacks/20270211_cashier_no_home.down.sql
INSERT INTO public.role_default_permissions (role_key, permission_key, allowed) VALUES
  ('cashier', 'dashboard.view', false)
ON CONFLICT (role_key, permission_key) DO UPDATE SET allowed = EXCLUDED.allowed;
