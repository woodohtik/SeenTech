-- seen-trust-compliance-task.md, phase 5 item 7 (the founder's approval of
-- 7 December 2026, with its eight conditions): a visitor's request that did
-- not become a customer is deleted for good after the time the privacy
-- policy says (src/legal/leadRetention.ts holds the same numbers).
--
--   * A request is deleted 12 months after its last change, unless it became
--     a customer: its status is 'paid', or its shop is subscribed.
--   * Someone on a waiting list (source 'waitlist_...') is kept until their
--     section opens, then 12 months more (from the opening, or from the
--     request's last change if that is later); and never past 24 months from
--     signing up, opened or not.
--   * The times and the opening dates are a setting, saas_settings
--     ['leads_retention']:
--       {"months": 12, "waitlist_max_months": 24,
--        "waitlist_opened": {"waitlist_womens": "2027-03-01"}}
--     A time under 1 month, or a cap under the time, is refused: the run
--     fails and deletes nothing.
--   * Rows are deleted from public.leads ONLY. sales_notifications pointed at
--     a lead with ON DELETE CASCADE, so deleting a lead would have deleted
--     its alert too; it is ON DELETE SET NULL now -- the alert stays (it holds
--     no name and no phone), pointing at no request.
--   * Each run adds one line to leads_retention_runs: when, and how many.
--     No name, no phone.
--   * "Last change" is kept true by the database: any update to a lead moves
--     updated_at (other functions change a lead's status without setting it).
--   * The database's only (no role may call it), once a day by pg_cron.
--
-- Test: supabase/tests/leads_retention_test.sql
-- Rollback: supabase/rollbacks/20270216_leads_retention.down.sql
-- (a deleted request does not come back).

INSERT INTO public.saas_settings (key, value) VALUES
  ('leads_retention', '{"months": 12, "waitlist_max_months": 24, "waitlist_opened": {}}'::jsonb)
ON CONFLICT (key) DO NOTHING;

DROP TRIGGER IF EXISTS leads_set_updated_at ON public.leads;
CREATE TRIGGER leads_set_updated_at BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $fk$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'public.sales_notifications'::regclass AND contype = 'f'
              AND confrelid = 'public.leads'::regclass
  LOOP
    EXECUTE format('ALTER TABLE public.sales_notifications DROP CONSTRAINT %I', c);
  END LOOP;
END $fk$;
ALTER TABLE public.sales_notifications ADD CONSTRAINT sales_notifications_lead_id_fkey
  FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.leads_retention_runs (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ran_at        timestamptz NOT NULL DEFAULT now(),
  deleted_count integer NOT NULL
);
ALTER TABLE public.leads_retention_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.leads_retention_runs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.leads_retention_runs TO authenticated;
DROP POLICY IF EXISTS leads_retention_runs_platform_read ON public.leads_retention_runs;
CREATE POLICY leads_retention_runs_platform_read ON public.leads_retention_runs
  FOR SELECT TO authenticated
  USING (public.app_is_super_admin());

CREATE OR REPLACE FUNCTION public.leads_retention_sweep()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_cfg     jsonb := COALESCE((SELECT value FROM public.saas_settings WHERE key = 'leads_retention'), '{}'::jsonb);
  v_months  integer := COALESCE((v_cfg->>'months')::integer, 12);
  v_max     integer := COALESCE((v_cfg->>'waitlist_max_months')::integer, 24);
  v_opened  jsonb := COALESCE(v_cfg->'waitlist_opened', '{}'::jsonb);
  v_deleted integer;
BEGIN
  IF v_months < 1 OR v_max < v_months THEN
    RAISE EXCEPTION 'leads_retention: months = %, waitlist_max_months = % -- refused, nothing deleted', v_months, v_max;
  END IF;

  WITH gone AS (
    DELETE FROM public.leads l
     WHERE l.status IS DISTINCT FROM 'paid'
       AND NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = l.tenant_id AND t.subscription_status = 'active')
       AND CASE
             WHEN starts_with(COALESCE(l.source, ''), 'waitlist_') THEN
               l.created_at < now() - make_interval(months => v_max)
               OR (jsonb_typeof(v_opened->l.source) = 'string'
                   AND GREATEST((v_opened->>l.source)::timestamptz, l.updated_at) < now() - make_interval(months => v_months))
             ELSE l.updated_at < now() - make_interval(months => v_months)
           END
    RETURNING 1
  )
  SELECT count(*) INTO v_deleted FROM gone;

  INSERT INTO public.leads_retention_runs (deleted_count) VALUES (v_deleted);
  RETURN v_deleted;
END $$;
REVOKE ALL ON FUNCTION public.leads_retention_sweep() FROM PUBLIC, anon, authenticated;

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- 23:30 UTC, 02:30 in Riyadh.
    PERFORM cron.schedule('seen_leads_retention_sweep', '30 23 * * *', $cron$SELECT public.leads_retention_sweep();$cron$);
  END IF;
END $outer$;
