-- seen-cron-timers-to-database-task.md, phase 1: the blog's sweep and the ZATCA queue are called from the
-- database (pg_cron + pg_net), not only from GitHub's late timer. The call reads its secret and its address
-- from the vault; without them it does nothing and does not fail. Only two paths, nobody else may call it,
-- and a request made here is never sent: it is rolled back with the test before pg_net's worker sees it.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/cron_timers_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(26);

-- 1. Nobody from the browser calls them.
SELECT ok(NOT has_function_privilege('anon', 'public.app_cron_call(text)', 'EXECUTE'), 'anon cannot call app_cron_call');
SELECT ok(NOT has_function_privilege('authenticated', 'public.app_cron_call(text)', 'EXECUTE'), 'authenticated cannot call app_cron_call');
SELECT ok(NOT has_function_privilege('anon', 'public.app_cron_http_failures()', 'EXECUTE'), 'anon cannot read the failures');
SELECT ok(NOT has_function_privilege('authenticated', 'public.app_cron_http_failures()', 'EXECUTE'), 'authenticated cannot read the failures');
SELECT ok(NOT has_function_privilege('anon', 'public.app_claim_blog_sweep()', 'EXECUTE'), 'anon cannot take the sweep');
SELECT ok(NOT has_function_privilege('authenticated', 'public.app_claim_blog_sweep()', 'EXECUTE'), 'authenticated cannot take the sweep');
SELECT ok(has_function_privilege('service_role', 'public.app_claim_blog_sweep()', 'EXECUTE'), 'the server takes the sweep');
SELECT ok(has_function_privilege('service_role', 'public.app_cron_http_failures()', 'EXECUTE'), 'the server reads the failures (platform-health)');

-- 2. Only the two paths.
SELECT throws_ok($$SELECT public.app_cron_call('/api/cron/platform-health')$$, '22023', NULL, 'a path outside the list is refused');
SELECT throws_ok($$SELECT public.app_cron_call(NULL)$$, '22023', NULL, 'no path is refused');

-- 3. Without the secrets: nothing is called, nothing fails.
-- Secrets already in this vault (staging's) are renamed out of the way, inside this rolled-back transaction.
SELECT vault.update_secret(id, new_name => 'cron-test-away-' || id::text) FROM vault.secrets WHERE name IN ('app_cron_secret', 'app_base_url');
CREATE TEMP TABLE queued_before AS SELECT count(*) AS n FROM net.http_request_queue;
SELECT is(public.app_cron_call('/api/cron/zatca-queue'), NULL, 'no secret in the vault: no call');
SELECT is((SELECT count(*) FROM net.http_request_queue), (SELECT n FROM queued_before), 'and no request is queued');

-- 4. An address that is not https://host: the secret is not sent there.
SELECT vault.create_secret('test-cron-secret', 'app_cron_secret');
CREATE TEMP TABLE base AS SELECT vault.create_secret('http://staging.seentech.io', 'app_base_url') AS id;
SELECT is(public.app_cron_call('/api/cron/zatca-queue'), NULL, 'an http:// address: no call');
SELECT vault.update_secret((SELECT id FROM base), 'https://staging.seentech.io/x?y');
SELECT is(public.app_cron_call('/api/cron/zatca-queue'), NULL, 'an address with a path or a query: no call');
SELECT is((SELECT count(*) FROM net.http_request_queue), (SELECT n FROM queued_before), 'still no request queued');

-- 5. With both: one POST to the address and the path, with the secret as the bearer.
SELECT vault.update_secret((SELECT id FROM base), 'https://staging.seentech.io/');
CREATE TEMP TABLE called AS SELECT public.app_cron_call('/api/cron/blog-rebuild-sweep') AS id;
SELECT isnt((SELECT id FROM called), NULL, 'with the secrets: a request');
SELECT is((SELECT url FROM net.http_request_queue WHERE id = (SELECT id FROM called)), 'https://staging.seentech.io/api/cron/blog-rebuild-sweep', 'to the address and the path, one slash');
SELECT is((SELECT method::text FROM net.http_request_queue WHERE id = (SELECT id FROM called)), 'POST', 'a POST');
SELECT is((SELECT headers->>'Authorization' FROM net.http_request_queue WHERE id = (SELECT id FROM called)), 'Bearer test-cron-secret', 'with the secret as the bearer');

-- 6. The two jobs, at their times. CI's local database has no pg_cron (the migration schedules nothing
--    there), so there the expected times stand in, as shop_deletion_by_founder_test.sql does; staging has it.
CREATE TEMP TABLE _jobs (blog text, zatca text);
DO $$
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    EXECUTE $q$INSERT INTO _jobs SELECT (SELECT schedule FROM cron.job WHERE jobname = 'seen_blog_rebuild_sweep'),
                                        (SELECT schedule FROM cron.job WHERE jobname = 'seen_zatca_queue')$q$;
  ELSE
    INSERT INTO _jobs VALUES ('*/15 * * * *', '*/5 * * * *');
  END IF;
END $$;
SELECT is((SELECT blog FROM _jobs), '*/15 * * * *', 'the blog''s sweep every 15 minutes (where pg_cron is)');
SELECT is((SELECT zatca FROM _jobs), '*/5 * * * *', 'the ZATCA queue every 5 minutes (where pg_cron is)');

-- 7. Two sweeps in the same minute: one takes it, the other does not; once it has passed, it is free again.
DELETE FROM saas_settings WHERE key = 'blog_sweep_lease';
SELECT ok(public.app_claim_blog_sweep() AND NOT public.app_claim_blog_sweep(), 'the first sweep takes it, the second in the same minute does not');
UPDATE saas_settings SET value = to_jsonb(now() - interval '1 second') WHERE key = 'blog_sweep_lease';
SELECT ok(public.app_claim_blog_sweep(), 'once its time has passed, the next sweep takes it');

-- 8. The failures: any answer but 200 (pg_net is used by app_cron_call only).
INSERT INTO net._http_response (id, status_code, content, created) VALUES
  (-101, 401, '{"error":"Unauthorized"}', now()),
  (-102, 200, '{"ok":true}', now());
SELECT is((SELECT array_agg(f.status_code ORDER BY f.id) FROM public.app_cron_http_failures() f WHERE f.id IN (-101, -102)), ARRAY[401], 'a 401 is a failure; a 200 is not');

-- 9. The ZATCA queue called twice in the same minute (GitHub's backup and the database): each row is
--    claimed once (FOR UPDATE SKIP LOCKED, then 'sending'), so each invoice is sent once.
SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, plan_id, inventory_strategy) VALUES
  ('a7720000-0000-4000-8000-000000000001', 'محل الطابور', 'cq@example.invalid', 'd7720000-0000-4000-8000-000000000001', '', 'active', true, 'mens_tailoring', 'free', 'centralized');
SET session_replication_role = origin;
INSERT INTO public.zatca_submissions (tenant_id, kind, ref_id) VALUES ('a7720000-0000-4000-8000-000000000001', 'invoice', 'e7720000-0000-4000-8000-000000000001');
SELECT is((SELECT count(*)::int FROM public.zatca_claim_submissions(1000) c WHERE c.ref_id = 'e7720000-0000-4000-8000-000000000001'), 1, 'the first call claims the due invoice');
SELECT is((SELECT count(*)::int FROM public.zatca_claim_submissions(1000) c WHERE c.ref_id = 'e7720000-0000-4000-8000-000000000001'), 0, 'the second call in the same minute does not get it again');

SELECT * FROM finish();
ROLLBACK;
