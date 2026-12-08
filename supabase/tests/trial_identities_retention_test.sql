-- seen-legal-final-decisions-2026-12-07.md, phase 2 item 3 (decision 12): a phone on
-- the list that stops a second free trial leaves it three years after the request
-- that put it there (public.trial_identities_retention_sweep,
-- 20270217000000_trial_identities_retention.sql).
--  * 3 years from first_trial_at; a later request does not start the time again.
--  * Rows go from public.trial_identities only.
--  * Each run records how many went, and nothing about who.
--  * A time under one year is refused and nothing is deleted.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/trial_identities_retention_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(14);

INSERT INTO public.saas_settings (key, value) VALUES ('trial_identities_retention', '{"years": 3}'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

INSERT INTO public.trial_identities (phone, email, first_trial_at, last_seen_at, trials_count) VALUES
  ('0599960001', NULL,                     now() - interval '3 years 1 day',  now() - interval '3 years 1 day', 1),
  ('0599960002', 'ti-in@example.invalid',  now() - interval '2 years 11 months', now() - interval '2 years 11 months', 1),
  ('0599960003', NULL,                     now() - interval '4 years',        now() - interval '1 month', 3),
  (NULL,         'ti-old@example.invalid', now() - interval '5 years',        now() - interval '5 years', 1);

SELECT is((SELECT public.has_used_trial('0599960001', NULL)), true, 'before the clean-up the old number still stops a second trial');

CREATE TEMP TABLE _before AS SELECT
  (SELECT count(*) FROM public.trial_identities) AS identities,
  (SELECT count(*) FROM public.leads) AS leads,
  (SELECT count(*) FROM public.tenants) AS tenants,
  (SELECT count(*) FROM public.trial_identities_retention_runs) AS runs;
CREATE TEMP TABLE _run1 AS SELECT public.trial_identities_retention_sweep() AS deleted;

SELECT is((SELECT count(*)::int FROM public.trial_identities WHERE phone = '0599960001'), 0, 'a number three years and a day after its request is off the list');
SELECT is((SELECT count(*)::int FROM public.trial_identities WHERE phone = '0599960002'), 1, 'one inside the three years stays');
SELECT is((SELECT count(*)::int FROM public.trial_identities WHERE phone = '0599960003'), 0, 'a later request does not start the three years again');
SELECT is((SELECT count(*)::int FROM public.trial_identities WHERE email = 'ti-old@example.invalid'), 0, 'a row with an email only is deleted the same way');
SELECT is((SELECT public.has_used_trial('0599960001', NULL)), false, 'after it the number may try again');
SELECT is((SELECT public.has_used_trial('0599960002', NULL)), true, 'and the one inside the time still may not');

SELECT ok((SELECT deleted FROM _run1) >= 3, 'the run says how many it deleted');
SELECT is((SELECT count(*) FROM public.trial_identities), (SELECT identities - (SELECT deleted FROM _run1) FROM _before), 'the list lost exactly that many');
SELECT is((SELECT count(*) FROM public.leads), (SELECT leads FROM _before), 'no request is deleted by it');
SELECT is((SELECT count(*) FROM public.tenants), (SELECT tenants FROM _before), 'no shop is deleted by it');
SELECT is((SELECT count(*) FROM public.trial_identities_retention_runs), (SELECT runs + 1 FROM _before), 'the run is recorded: when and how many');

-- A time under one year: refused, and nothing goes.
UPDATE public.saas_settings SET value = '{"years": 0}'::jsonb WHERE key = 'trial_identities_retention';
SELECT throws_like('SELECT public.trial_identities_retention_sweep()', '%refused, nothing deleted%', 'a time under one year is refused');
SELECT is((SELECT count(*)::int FROM public.trial_identities WHERE phone = '0599960002'), 1, 'and nothing is deleted by the refused run');

SELECT * FROM finish();
ROLLBACK;
