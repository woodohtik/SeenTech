-- Rollback of supabase/migrations/20270216000000_leads_retention.sql
-- (seen-trust-compliance-task.md, phase 5 item 7). The daily clean-up stops
-- and its parts go. A request it already deleted does NOT come back. The
-- record of its runs is dropped with it (counts only).
DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'seen_leads_retention_sweep') THEN
    PERFORM cron.unschedule('seen_leads_retention_sweep');
  END IF;
END $outer$;
DROP FUNCTION IF EXISTS public.leads_retention_sweep();
DROP TABLE IF EXISTS public.leads_retention_runs;
DROP TRIGGER IF EXISTS leads_set_updated_at ON public.leads;
ALTER TABLE public.sales_notifications DROP CONSTRAINT IF EXISTS sales_notifications_lead_id_fkey;
ALTER TABLE public.sales_notifications ADD CONSTRAINT sales_notifications_lead_id_fkey
  FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE;
DELETE FROM public.saas_settings WHERE key = 'leads_retention';
