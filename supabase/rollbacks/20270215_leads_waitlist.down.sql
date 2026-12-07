-- Rollback of supabase/migrations/20270215000000_leads_waitlist.sql
-- (seen-seo-home-landing-pages-task.md, phase 4). The columns stay (dropping
-- them would lose what visitors sent); the browser insert and the trigger
-- come back as they were.
DROP TRIGGER IF EXISTS leads_register_trial_identity ON public.leads;
CREATE TRIGGER leads_register_trial_identity AFTER INSERT ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.trg_register_trial_identity();
DROP POLICY IF EXISTS leads_platform_status ON public.leads;
DROP POLICY IF EXISTS leads_platform_read ON public.leads;
GRANT INSERT ON public.leads TO anon;
DROP POLICY IF EXISTS leads_anon_insert ON public.leads;
CREATE POLICY leads_anon_insert ON public.leads FOR INSERT TO anon WITH CHECK (true);
