-- Rollback of supabase/migrations/20270217000000_trial_identities_retention.sql
-- (seen-legal-final-decisions-2026-12-07.md, phase 2 item 3). The daily
-- clean-up stops and its parts go. A row it already deleted does NOT come
-- back. The record of its runs is dropped with it (counts only).
DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'seen_trial_identities_retention_sweep') THEN
      PERFORM cron.unschedule('seen_trial_identities_retention_sweep');
    END IF;
  END IF;
END $outer$;
DROP FUNCTION IF EXISTS public.trial_identities_retention_sweep();
DROP TABLE IF EXISTS public.trial_identities_retention_runs;
DELETE FROM public.saas_settings WHERE key = 'trial_identities_retention';
