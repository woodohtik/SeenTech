-- seen-seo-home-landing-pages-task.md, phase 4: who writes and reads
-- public.leads, and a waitlist row is not a trial.
--  * The browser (anon) no longer writes; the server does, with its own key.
--  * Only the platform admin reads and moves a lead; a shop's owner does not.
--  * A waitlist row records no trial identity; a demo request still does.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/leads_waitlist_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(8);

INSERT INTO auth.users (id, email) VALUES
  ('de000000-0000-4000-8000-0000000000a1', 'lw-admin@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('de000000-0000-4000-8000-0000000000a1', 'lw-admin@example.invalid');
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('de000000-0000-4000-8000-0000000000a1', 'Platform', 'lw-admin@example.invalid', 'super_admin', true, false);
SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES
  ('ae000000-0000-4000-8000-0000000000a1', 'Leads Shop', 'lw-own@example.invalid', '0500000g01', 'active', true, 'mens_tailoring');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('ce000000-0000-4000-8000-0000000000a1', 'ae000000-0000-4000-8000-0000000000a1', 'de000000-0000-4000-8000-0000000000b1', 'Owner', 'lw-o@example.invalid', 'owner', 'active');
SET session_replication_role = DEFAULT;

-- The server's writes (service role, as POST /api/leads).
INSERT INTO public.leads (name, phone, source, status, city, interest) VALUES
  ('مشغل الاختبار', '0599990001', 'waitlist_womens', 'waitlist', 'جدة', 'abayas');
INSERT INTO public.leads (name, phone, business_type, source, status) VALUES
  ('محل الاختبار', '0599990002', 'mens', 'landing_demo', 'new');
SELECT is((SELECT count(*)::int FROM public.trial_identities WHERE phone = '0599990001'), 0, 'a waitlist row records no trial identity');
SELECT is((SELECT count(*)::int FROM public.trial_identities WHERE phone = '0599990002'), 1, 'a demo request still does');

SET LOCAL ROLE anon;
SELECT throws_ok($$INSERT INTO public.leads (name, phone) VALUES ('x', '0599990003')$$, '42501', NULL, 'the browser no longer writes a lead');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"de000000-0000-4000-8000-0000000000b1"}';
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone IN ('0599990001', '0599990002')), 0, 'a shop owner reads no leads');
SELECT throws_ok($$INSERT INTO public.leads (name, phone) VALUES ('x', '0599990004')$$, '42501', NULL, 'nor writes one');

SET LOCAL request.jwt.claims = '{"sub":"de000000-0000-4000-8000-0000000000a1"}';
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone IN ('0599990001', '0599990002')), 2, 'the platform admin reads them');
UPDATE public.leads SET status = 'contacted' WHERE phone = '0599990001';
SELECT is((SELECT status FROM public.leads WHERE phone = '0599990001'), 'contacted', 'and moves their status');
RESET ROLE;

SELECT is((SELECT status FROM public.leads WHERE phone = '0599990002'), 'new', 'the demo request kept its own status');

SELECT * FROM finish();
ROLLBACK;
