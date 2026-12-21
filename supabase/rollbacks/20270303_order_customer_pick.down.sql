-- Undo 20270303000000_order_customer_pick.sql. Run the previous app build first (it reads the
-- customers itself and does not call this function); nothing else depends on either.
DROP FUNCTION IF EXISTS public.order_customer_pick(text, text, integer);
DROP INDEX IF EXISTS public.idx_orders_tenant_created;
