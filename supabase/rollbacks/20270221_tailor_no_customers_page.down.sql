-- Rollback of 20270221000001_tailor_no_customers_page.sql: the tailor's default «العملاء» page back.
UPDATE public.role_default_permissions SET allowed = true WHERE role_key = 'tailor' AND permission_key = 'customers.view';
