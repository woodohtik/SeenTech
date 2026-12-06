-- Rollback of 20270213000000_report_open_order_readings.sql: the home pages
-- go back to counting in the browser (redeploy the app from before it).
DROP FUNCTION IF EXISTS public.report_open_order_readings(uuid, timestamptz, integer);
