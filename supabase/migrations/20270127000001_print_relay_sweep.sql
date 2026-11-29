-- seen-vercel-usage-print-agent-task.md, phase 1 (item 4), through
-- seen-vercel-usage-round2-task.md, phase 4: the print relay's clean-up
-- leaves the Vercel function (a 30-second timer kept it querying while it
-- lived) for pg_cron, every minute. The same rules as printRelay.ts's sweep:
--   * finished jobs (done / failed) kept 10 minutes;
--   * a job sent and unconfirmed for 2 minutes fails;
--   * a job queued for 30 minutes fails (no agent took it);
--   * a station unseen for 14 days goes; expired pairing attempts go.
-- The database's only (no role may call it).
--
-- Test: supabase/tests/print_relay_sweep_test.sql
-- Rollback: supabase/rollbacks/20270127_print_relay_sweep.down.sql

CREATE OR REPLACE FUNCTION public.print_relay_sweep()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  DELETE FROM public.print_jobs WHERE status IN ('done', 'failed') AND updated_at < now() - interval '10 minutes';
  UPDATE public.print_jobs SET status = 'failed', error = 'انقطع الاتصال بوسيط الطباعة قبل تأكيد الطباعة.', updated_at = now()
   WHERE status = 'sent' AND updated_at < now() - interval '2 minutes';
  UPDATE public.print_jobs SET status = 'failed',
         error = 'لم يستلم وسيط الطباعة هذه المهمة خلال مدة معقولة (المحطة غير متصلة على الأرجح).', updated_at = now()
   WHERE status = 'queued' AND created_at < now() - interval '30 minutes';
  DELETE FROM public.print_stations WHERE last_seen_at < now() - interval '14 days';
  DELETE FROM public.print_pair_attempts WHERE reset_at < now();
END $$;
REVOKE ALL ON FUNCTION public.print_relay_sweep() FROM PUBLIC, anon, authenticated;

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('seen_print_relay_sweep', '* * * * *', $cron$SELECT public.print_relay_sweep();$cron$);
  END IF;
END $outer$;
