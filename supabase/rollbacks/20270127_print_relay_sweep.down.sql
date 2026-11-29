-- Rollback of 20270127000001_print_relay_sweep.sql. (printRelay.ts's timer
-- must come back with it, or nothing cleans up.)
DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('seen_print_relay_sweep');
  END IF;
EXCEPTION WHEN others THEN NULL;
END $outer$;
DROP FUNCTION IF EXISTS public.print_relay_sweep();
