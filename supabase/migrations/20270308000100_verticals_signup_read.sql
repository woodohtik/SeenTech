-- seen-trial-skip-setup-task.md: «نشاط محلك» is chosen on the sign-up screen, before there is a
-- session. The visitor reads the active activities (their names, readiness and what each one turns
-- on -- the same facts the public site lists), and nothing else: no write policy is added.
-- Rollback: supabase/rollbacks/20270308_verticals_signup_read.down.sql

DROP POLICY IF EXISTS verticals_signup_read ON public.verticals;
CREATE POLICY verticals_signup_read ON public.verticals
  FOR SELECT TO anon
  USING (is_active);
