-- Rollback of 20270126000002_partial_deliveries.sql.
DROP FUNCTION IF EXISTS public.record_partial_delivery(uuid, jsonb, text, text);
DROP FUNCTION IF EXISTS public.order_delivery_remaining(uuid);
DROP TABLE IF EXISTS public.order_deliveries;
