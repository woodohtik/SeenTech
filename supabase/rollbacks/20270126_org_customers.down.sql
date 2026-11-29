-- Rollback of 20270126000003_org_customers.sql.
DROP FUNCTION IF EXISTS public.list_overdue_orders();
ALTER TABLE public.customers
  DROP COLUMN IF EXISTS payment_due_days, DROP COLUMN IF EXISTS payment_deposit_percent,
  DROP COLUMN IF EXISTS delivery_addresses, DROP COLUMN IF EXISTS contact_phone, DROP COLUMN IF EXISTS contact_name;
