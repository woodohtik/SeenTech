-- seen-legal-final-decisions-2026-12-07.md, phase 2 item 3 (decision 12): the
-- list that stops a second free trial keeps a phone (and an email) for three
-- years, as the privacy policy says (src/legal/leadRetention.ts,
-- TRIAL_IDENTITY_YEARS, holds the same number).
--
--   * A row leaves public.trial_identities 3 years after its first request
--     (first_trial_at). A later request from the same number does not start
--     the time again: no number is on the list more than 3 years after the
--     request that put it there.
--   * The time is a setting, saas_settings['trial_identities_retention']:
--       {"years": 3}
--     Under 1 year is refused: the run fails and deletes nothing.
--   * Rows are deleted from public.trial_identities ONLY.
--   * Each run adds one line to trial_identities_retention_runs: when, and
--     how many. No phone, no email.
--   * The database's only (no role may call it), once a day by pg_cron.
--
-- Test: supabase/tests/trial_identities_retention_test.sql
-- Rollback: supabase/rollbacks/20270217_trial_identities_retention.down.sql
-- (a deleted row does not come back).

INSERT INTO public.saas_settings (key, value) VALUES
  ('trial_identities_retention', '{"years": 3}'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.trial_identities_retention_runs (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ran_at        timestamptz NOT NULL DEFAULT now(),
  deleted_count integer NOT NULL
);
ALTER TABLE public.trial_identities_retention_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trial_identities_retention_runs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.trial_identities_retention_runs TO authenticated;
DROP POLICY IF EXISTS trial_identities_retention_runs_platform_read ON public.trial_identities_retention_runs;
CREATE POLICY trial_identities_retention_runs_platform_read ON public.trial_identities_retention_runs
  FOR SELECT TO authenticated
  USING (public.app_is_super_admin());

CREATE OR REPLACE FUNCTION public.trial_identities_retention_sweep()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_cfg     jsonb := COALESCE((SELECT value FROM public.saas_settings WHERE key = 'trial_identities_retention'), '{}'::jsonb);
  v_years   integer := COALESCE((v_cfg->>'years')::integer, 3);
  v_deleted integer;
BEGIN
  IF v_years < 1 THEN
    RAISE EXCEPTION 'trial_identities_retention: years = % -- refused, nothing deleted', v_years;
  END IF;

  WITH gone AS (
    DELETE FROM public.trial_identities ti
     WHERE ti.first_trial_at < now() - make_interval(years => v_years)
    RETURNING 1
  )
  SELECT count(*) INTO v_deleted FROM gone;

  INSERT INTO public.trial_identities_retention_runs (deleted_count) VALUES (v_deleted);
  RETURN v_deleted;
END $$;
REVOKE ALL ON FUNCTION public.trial_identities_retention_sweep() FROM PUBLIC, anon, authenticated;

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- 23:40 UTC, 02:40 in Riyadh (after the leads clean-up).
    PERFORM cron.schedule('seen_trial_identities_retention_sweep', '40 23 * * *', $cron$SELECT public.trial_identities_retention_sweep();$cron$);
  END IF;
END $outer$;
