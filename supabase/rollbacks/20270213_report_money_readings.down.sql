-- Rollback of 20270213000001_report_money_readings.sql: the home pages go
-- back to summing in the browser (redeploy the app from before it).
DROP FUNCTION IF EXISTS public.report_money_readings(date, date, uuid, timestamptz);
