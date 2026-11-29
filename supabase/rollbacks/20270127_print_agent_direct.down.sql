-- Rollback of 20270127000002_print_agent_direct.sql. (Agents on the direct
-- mode fall back to the old path after three failed calls.)
DROP FUNCTION IF EXISTS public.print_agent_report_result(text, text, text, boolean, text, integer);
DROP FUNCTION IF EXISTS public.print_agent_claim_job(text, text);
DROP FUNCTION IF EXISTS public.app_print_station_ok(text, text);
