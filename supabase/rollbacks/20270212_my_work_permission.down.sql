-- Rollback of 20270212000001_my_work_permission.sql.
DELETE FROM public.role_default_permissions WHERE permission_key = 'orders.my_work';
