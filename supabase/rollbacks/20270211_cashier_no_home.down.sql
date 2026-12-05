-- Rollback of 20270211000000_cashier_no_home.sql: the cashier's default «الرئيسية» back.
UPDATE public.role_default_permissions SET allowed = true WHERE role_key = 'cashier' AND permission_key = 'dashboard.view';
