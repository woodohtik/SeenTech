-- seen-trust-compliance-task.md, phase 5 item 7: a visitor's request that did
-- not become a customer is deleted after the time the privacy policy says
-- (public.leads_retention_sweep, 20270216000000_leads_retention.sql).
--  * 12 months after its last change, unless it became a customer.
--  * Someone on a waiting list is kept until their section opens, then 12
--    months more; and never past 24 months from signing up.
--  * Rows go from public.leads only: no other table loses a row.
--  * Each run records how many went, and nothing about who.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/leads_retention_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(26);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, subscription_status, is_trial) VALUES
  ('af000000-0000-4000-8000-0000000000a1', 'Retention Shop', 'lr-own@example.invalid', '0500000r01', 'active', true, 'mens_tailoring', 'active', false);
SET session_replication_role = DEFAULT;

-- The settings as the migration writes them: 12 months, 24 at most, no section open yet.
INSERT INTO public.saas_settings (key, value) VALUES
  ('leads_retention', '{"months": 12, "waitlist_max_months": 24, "waitlist_opened": {}}'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

INSERT INTO public.leads (name, phone, source, status, tenant_id, created_at, updated_at) VALUES
  ('قديم ما رد',        '0599970001', 'landing_demo',      'new',       NULL, now() - interval '13 months', now() - interval '13 months'),
  ('داخل المدة',        '0599970002', 'landing_demo',      'contacted', NULL, now() - interval '11 months', now() - interval '11 months'),
  ('صار عميل',          '0599970003', 'landing_demo',      'paid',      NULL, now() - interval '30 months', now() - interval '30 months'),
  ('عميل بحالة ثانية',  '0599970004', 'landing_demo',      'contacted', 'af000000-0000-4000-8000-0000000000a1', now() - interval '30 months', now() - interval '30 months'),
  ('انتظار قسم مقفل',   '0599970005', 'waitlist_womens',   'waitlist',  NULL, now() - interval '13 months', now() - interval '13 months'),
  ('انتظار فوق السقف',  '0599970006', 'waitlist_womens',   'waitlist',  NULL, now() - interval '25 months', now() - interval '25 months'),
  ('تنبيه مبيعات',      '0599970007', 'landing_demo',      'slg',       NULL, now() - interval '14 months', now() - interval '14 months'),
  ('قديم وتعدّل اليوم', '0599970008', 'landing_demo',      'new',       NULL, now() - interval '13 months', now() - interval '13 months'),
  ('قديم بدون حالة',    '0599970009', 'landing',           NULL,        NULL, now() - interval '13 months', now() - interval '13 months');
INSERT INTO public.sales_notifications (lead_id, type, message)
  SELECT id, 'slg_handoff', 'x' FROM public.leads WHERE phone = '0599970007';

-- A change today is the request's last change: the 12 months start again.
UPDATE public.leads SET status = 'contacted' WHERE phone = '0599970008';
SELECT ok((SELECT updated_at > now() - interval '1 minute' FROM public.leads WHERE phone = '0599970008'), 'any change to a request moves its last-change time');

CREATE TEMP TABLE _before AS SELECT
  (SELECT count(*) FROM public.leads) AS leads,
  (SELECT count(*) FROM public.sales_notifications) AS alerts,
  (SELECT count(*) FROM public.trial_identities) AS identities,
  (SELECT count(*) FROM public.tenants) AS tenants,
  (SELECT count(*) FROM public.leads_retention_runs) AS runs;
CREATE TEMP TABLE _run1 AS SELECT public.leads_retention_sweep() AS deleted;

SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970001'), 0, 'a request 13 months unchanged is deleted');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970009'), 0, 'so is an old one with no status at all');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970002'), 1, 'one inside the 12 months stays');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970003'), 1, 'a request that became a customer is never deleted');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970004'), 1, 'nor one whose shop is subscribed, whatever its status says');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970005'), 1, 'a waiting-list sign-up is kept while its section is not open');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970006'), 0, 'but not past 24 months from signing up');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970008'), 1, 'an old request changed today stays');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970007'), 0, 'a request with a sales alert is deleted like any other');

-- Rows go from leads only.
SELECT is((SELECT count(*) FROM public.sales_notifications), (SELECT alerts FROM _before), 'no sales alert is deleted with its request');
SELECT is((SELECT count(*)::int FROM public.sales_notifications WHERE message = 'x' AND lead_id IS NULL), 1, 'the alert stays, pointing at no request');
SELECT is((SELECT count(*) FROM public.trial_identities), (SELECT identities FROM _before), 'no trial identity is deleted');
SELECT is((SELECT count(*) FROM public.tenants), (SELECT tenants FROM _before), 'no shop is deleted');

-- The run is recorded: how many, and nothing else.
SELECT is((SELECT deleted::bigint FROM _run1), (SELECT leads FROM _before) - (SELECT count(*) FROM public.leads), 'the function returns how many it deleted');
SELECT is((SELECT count(*) FROM public.leads_retention_runs), (SELECT runs + 1 FROM _before), 'each run adds one line to the record');
SELECT is((SELECT deleted_count FROM public.leads_retention_runs ORDER BY id DESC LIMIT 1), (SELECT deleted FROM _run1), 'the line holds the number deleted');
SELECT is((SELECT string_agg(column_name, ',' ORDER BY column_name) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'leads_retention_runs'),
          'deleted_count,id,ran_at', 'and no name, phone or any other detail');

-- A section opens: 12 months from that day (or from the request's last change, if later).
UPDATE public.saas_settings SET value = jsonb_set(value, '{waitlist_opened}', jsonb_build_object('waitlist_curtains', to_char(now() - interval '13 months', 'YYYY-MM-DD')))
 WHERE key = 'leads_retention';
INSERT INTO public.leads (name, phone, source, status, created_at, updated_at) VALUES
  ('قبل الفتح بكثير',    '0599970011', 'waitlist_curtains', 'waitlist',  now() - interval '20 months', now() - interval '20 months'),
  ('تواصلنا بعد الفتح',  '0599970012', 'waitlist_curtains', 'contacted', now() - interval '20 months', now() - interval '2 months'),
  ('قسم ثاني ما انفتح',  '0599970013', 'waitlist_womens',   'waitlist',  now() - interval '20 months', now() - interval '20 months');
SELECT public.leads_retention_sweep();
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970011'), 0, 'a sign-up is deleted 12 months after its section opened');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970012'), 1, 'one we were in touch with since stays 12 months from that');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970013'), 1, 'and another section''s sign-ups still wait for theirs');

UPDATE public.saas_settings SET value = jsonb_set(value, '{waitlist_opened}', jsonb_build_object('waitlist_womens', to_char(now() - interval '6 months', 'YYYY-MM-DD')))
 WHERE key = 'leads_retention';
SELECT public.leads_retention_sweep();
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone IN ('0599970005', '0599970013')), 2, 'a section open for 6 months: its sign-ups are inside their 12');

-- The time is a setting.
UPDATE public.saas_settings SET value = jsonb_set(value, '{months}', '6') WHERE key = 'leads_retention';
SELECT public.leads_retention_sweep();
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone = '0599970002'), 0, 'with 6 months set, the request 11 months unchanged goes');

-- A setting that would empty the list is refused, and nothing is deleted.
UPDATE public.saas_settings SET value = jsonb_set(value, '{months}', '0') WHERE key = 'leads_retention';
SELECT throws_ok($$SELECT public.leads_retention_sweep()$$, 'P0001', NULL, 'a time of 0 months is refused');
SELECT is((SELECT count(*)::int FROM public.leads WHERE phone IN ('0599970003', '0599970004', '0599970008', '0599970012')), 4, 'and it deletes nothing');

-- The database's only: no signed-in user runs it.
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.leads_retention_sweep()$$, '42501', NULL, 'no user may run the clean-up');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
