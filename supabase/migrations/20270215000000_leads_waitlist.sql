-- seen-seo-home-landing-pages-task.md, phase 4 (question 8), and
-- seen-trust-compliance-task.md, phase 5 item 1: «سجل اهتمامك» and the
-- landing page's «احجز عرضاً» are kept in public.leads, through the server.
--   * Two columns for the waitlist (the city, the kind of work), the privacy
--     policy's version the visitor agreed to, and when the row last changed
--     (the same phone within 24 hours updates its row, POST /api/leads).
--   * No more writing from the browser: leads_anon_insert goes; the server
--     writes with its own key, after checking and rate-limiting.
--   * Only the platform admin reads them, and moves their status.
--   * A waitlist row is not a trial: status 'waitlist' (slg_sweep takes only
--     'new' and 'trial'), and the trial-identity trigger skips it.
-- Rollback: supabase/rollbacks/20270215_leads_waitlist.down.sql
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS interest text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS privacy_version text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS leads_phone_source_idx ON public.leads (phone, source, created_at DESC);

DROP POLICY IF EXISTS leads_anon_insert ON public.leads;
REVOKE INSERT, UPDATE, DELETE ON public.leads FROM anon;

DROP POLICY IF EXISTS leads_platform_read ON public.leads;
CREATE POLICY leads_platform_read ON public.leads
  FOR SELECT TO authenticated
  USING (public.app_is_super_admin());

DROP POLICY IF EXISTS leads_platform_status ON public.leads;
CREATE POLICY leads_platform_status ON public.leads
  FOR UPDATE TO authenticated
  USING (public.app_is_super_admin())
  WITH CHECK (public.app_is_super_admin());

DROP TRIGGER IF EXISTS leads_register_trial_identity ON public.leads;
CREATE TRIGGER leads_register_trial_identity AFTER INSERT ON public.leads
  FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM 'waitlist')
  EXECUTE FUNCTION public.trg_register_trial_identity();
