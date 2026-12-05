-- Rollback of 20270209000000_reports_inventory_permission.sql.
DELETE FROM public.role_default_permissions WHERE permission_key = 'reports.inventory';
