-- Undoes 20270310000000_cron_timers_to_database.sql (seen-cron-timers-to-database-task.md).
-- GitHub's workflows still call both routes, so publishing and the ZATCA queue go back to its timer.
-- The vault's two secrets are the founder's: delete them by hand if they are no longer wanted.
DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobname) FROM cron.job WHERE jobname IN ('seen_blog_rebuild_sweep', 'seen_zatca_queue');
  END IF;
END $outer$;

DROP FUNCTION IF EXISTS public.app_cron_call(text);
DROP FUNCTION IF EXISTS public.app_cron_http_failures();
DROP FUNCTION IF EXISTS public.app_claim_blog_sweep();
DELETE FROM public.saas_settings WHERE key = 'blog_sweep_lease';
-- pg_net was added by this migration and nothing else uses it.
DROP EXTENSION IF EXISTS pg_net;
