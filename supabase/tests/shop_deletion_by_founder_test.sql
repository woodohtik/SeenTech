-- seen-legal-final-decisions-2026-12-07.md, phase 2 item 2 (decisions 10 and 11;
-- 20270217000001_shop_deletion_by_founder.sql):
--  * a locked shop keeps its data 90 days from the lock;
--  * nothing in the database deletes a shop's data by itself;
--  * the platform admin gets the list of shops whose time has come, with the
--    day the deletion is due by (30 days later), and no one else does;
--  * when the founder deletes a shop, Seen's own financial records of it (its
--    subscription requests with the transfer proof, its receipts) stay, ten years.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/shop_deletion_by_founder_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(27);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, subscription_status, is_trial, trial_ends_at, subscription_end_date, locked_at, purge_at, trashed_at) VALUES
  ('ad000000-0000-4000-8000-0000000000a1', 'Trial Just Ended',  'sd-1@example.invalid', '0500000d01', 'active', true, 'mens_tailoring', 'trial',  true,  now() - interval '1 hour', NULL, NULL, NULL, NULL),
  ('ad000000-0000-4000-8000-0000000000a2', 'Paid Four Days Out','sd-2@example.invalid', '0500000d02', 'active', true, 'mens_tailoring', 'active', false, NULL, now() - interval '4 days', NULL, NULL, NULL),
  ('ad000000-0000-4000-8000-0000000000a3', 'Paid In Grace',     'sd-3@example.invalid', '0500000d03', 'active', true, 'mens_tailoring', 'active', false, NULL, now() - interval '2 days', NULL, NULL, NULL),
  ('ad000000-0000-4000-8000-0000000000a4', 'Locked Long Ago',   'sd-4@example.invalid', '0500000d04', 'active', true, 'mens_tailoring', 'locked', true,  now() - interval '200 days', NULL, now() - interval '200 days', now() - interval '110 days', NULL),
  ('ad000000-0000-4000-8000-0000000000a5', 'Locked Last Week',  'sd-5@example.invalid', '0500000d05', 'active', true, 'mens_tailoring', 'locked', false, NULL, now() - interval '10 days', now() - interval '7 days', now() + interval '83 days', NULL),
  ('ad000000-0000-4000-8000-0000000000a6', 'Shop To Delete',    'sd-6@example.invalid', '0500000d06', 'active', true, 'mens_tailoring', 'locked', false, NULL, now() - interval '130 days', now() - interval '127 days', now() - interval '37 days', now() - interval '2 hours');
INSERT INTO public.subscription_requests (id, tenant_id, tenant_name, plan_id, plan_name, amount, payment_method, proof_url, status, created_at) VALUES
  ('ad000000-0000-4000-8000-0000000000b1', 'ad000000-0000-4000-8000-0000000000a6', 'Shop To Delete', 'basic', 'الأساسية', 999, 'bank_transfer', 'proofs/sd-6/transfer.jpg', 'approved', now() - interval '400 days'),
  ('ad000000-0000-4000-8000-0000000000b2', 'ad000000-0000-4000-8000-0000000000a4', 'Locked Long Ago', 'basic', 'الأساسية', 999, 'bank_transfer', 'proofs/sd-4/transfer.jpg', 'pending',  now() - interval '1 day');
INSERT INTO public.saas_subscription_payments (id, tenant_id, request_id, plan_id, plan_name, amount, payment_method, receipt_number, created_at) VALUES
  ('ad000000-0000-4000-8000-0000000000c1', 'ad000000-0000-4000-8000-0000000000a6', 'ad000000-0000-4000-8000-0000000000b1', 'basic', 'الأساسية', 999, 'bank_transfer', 'SD-TEST-0001', now() - interval '399 days');
INSERT INTO public.tenant_data_exports (tenant_id, tenant_name, requested_by, data) VALUES
  ('ad000000-0000-4000-8000-0000000000a6', 'Shop To Delete', 'sd-admin', '{}'::jsonb);
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('ad000000-0000-4000-8000-0000000000e1', 'SD Admin', 'sd-admin@example.invalid', 'super_admin', true, false);
SET session_replication_role = DEFAULT;

-- Nothing deletes by itself.
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'trial_purge_sweep'),
  'the function that deleted a locked shop''s data by itself is gone');
CREATE TEMP TABLE _cron (purge_jobs integer);
DO $$
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    EXECUTE $q$INSERT INTO _cron SELECT count(*) FROM cron.job WHERE jobname = 'seen_trial_purge' OR command ILIKE '%purge%'$q$;
  ELSE
    INSERT INTO _cron VALUES (0);
  END IF;
END $$;
SELECT is((SELECT purge_jobs FROM _cron), 0, 'and no scheduled job purges');

-- The lock: 90 days from it.
SELECT public.trial_lock_sweep();
SELECT is((SELECT subscription_status::text FROM public.tenants WHERE id = 'ad000000-0000-4000-8000-0000000000a1'), 'locked', 'a trial that ended is locked');
SELECT ok((SELECT purge_at BETWEEN locked_at + interval '90 days' - interval '1 minute' AND locked_at + interval '90 days' + interval '1 minute'
             FROM public.tenants WHERE id = 'ad000000-0000-4000-8000-0000000000a1'), 'and its data is kept 90 days from the lock');
SELECT is((SELECT subscription_status::text FROM public.tenants WHERE id = 'ad000000-0000-4000-8000-0000000000a2'), 'locked', 'a subscription three days past its end is locked');
SELECT ok((SELECT purge_at > now() + interval '89 days' FROM public.tenants WHERE id = 'ad000000-0000-4000-8000-0000000000a2'), 'with the same 90 days');
SELECT is((SELECT subscription_status::text FROM public.tenants WHERE id = 'ad000000-0000-4000-8000-0000000000a3'), 'active', 'inside the three days it is not locked yet');
SELECT is((SELECT count(*)::int FROM public.tenants WHERE id = 'ad000000-0000-4000-8000-0000000000a4'), 1, 'a shop long past its time is still there after the sweep');
SELECT is((SELECT count(*)::int FROM public.subscription_requests WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a4'), 1, 'with what it had');

-- The list is the platform admin's only.
SELECT set_config('request.jwt.claims', '{"sub":"ad000000-0000-4000-8000-0000000000ff","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok('SELECT * FROM public.admin_shops_due_deletion()', '42501', NULL, 'someone who is not the platform admin does not get the list');
SELECT is((SELECT count(*)::int FROM public.subscription_record_archive), 0, 'nor the archive of subscription records');
RESET ROLE;

SELECT set_config('request.jwt.claims', '{"sub":"ad000000-0000-4000-8000-0000000000e1","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
CREATE TEMP TABLE _due AS SELECT * FROM public.admin_shops_due_deletion();
RESET ROLE;
SELECT is((SELECT is_due FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a4'), true, 'a shop past its 90 days is due');
SELECT ok((SELECT delete_by = data_kept_until + interval '30 days' FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a4'), 'its deletion is due by 30 days after them');
SELECT is((SELECT days_to_deadline FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a4'), -80, 'and the list says how far past (or before) that day it is');
SELECT is((SELECT pending_request FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a4'), true, 'a payment proof waiting for review is flagged');
SELECT is((SELECT is_due FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a5'), false, 'a shop inside its 90 days is listed, not due');
SELECT is((SELECT days_to_deadline FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a5'), 113, 'with its days to the deadline');
SELECT is((SELECT count(*)::int FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a3'), 0, 'an active shop is not on the list');
SELECT is((SELECT exported_after_trash FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a6'), true, 'a shop in the trash with its export is marked ready');
SELECT is((SELECT was_trial FROM _due WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a5'), false, 'paid shops are on it as trial shops are');

-- The founder deletes one: Seen's financial records of it stay.
SET LOCAL ROLE authenticated;
SELECT lives_ok($$SELECT public.permanently_delete_tenant('ad000000-0000-4000-8000-0000000000a6', 'Shop To Delete')$$, 'the founder deletes the shop, its name typed');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.tenants WHERE id = 'ad000000-0000-4000-8000-0000000000a6'), 0, 'the shop is gone');
SELECT is((SELECT count(*)::int FROM public.subscription_requests WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a6'), 0, 'its rows went with it');
SELECT is((SELECT record->>'proof_url' FROM public.subscription_record_archive WHERE kind = 'request' AND record_id = 'ad000000-0000-4000-8000-0000000000b1'),
  'proofs/sd-6/transfer.jpg', 'its subscription request is kept, with the transfer proof''s address');
SELECT is((SELECT record->>'receipt_number' FROM public.subscription_record_archive WHERE kind = 'receipt' AND record_id = 'ad000000-0000-4000-8000-0000000000c1'),
  'SD-TEST-0001', 'and its subscription receipt');
SELECT ok((SELECT bool_and(retain_until = (recorded_at + interval '10 years')::date) FROM public.subscription_record_archive WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a6'),
  'each kept ten years from its date');
SELECT is((SELECT count(*)::int FROM public.subscription_record_archive WHERE tenant_id = 'ad000000-0000-4000-8000-0000000000a6'), 2, 'two records, no more');

SELECT * FROM finish();
ROLLBACK;
