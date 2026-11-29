-- seen-vercel-usage-print-agent-task.md, phase 2: the print agent asks
-- Supabase directly (no Vercel function held open): print_agent_claim_job and
-- print_agent_report_result, with the public key and the station's token.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/print_agent_direct_test.sql
BEGIN;
SELECT plan(10);

SET session_replication_role = replica;
INSERT INTO public.print_stations (id, tenant_id, agent_token, client_token, hostname, platform, agent_version, printers, last_seen_at) VALUES
  ('st-direct-a', NULL, 'token-a', 'cli-a', 'pc-a', 'win32', '2', '[]', now() - interval '5 minutes'),
  ('st-direct-b', NULL, 'token-b', 'cli-b', 'pc-b', 'win32', '2', '[]', now());
INSERT INTO public.print_jobs (id, station_id, target, printer, data_base64, doc_name, copies, status, created_at, updated_at) VALUES
  ('job-a1', 'st-direct-a', 'spooler', 'EPSON', 'QQ==', 'r1', 1, 'queued', now() - interval '20 seconds', now()),
  ('job-a2', 'st-direct-a', 'spooler', 'EPSON', 'Qg==', 'r2', 1, 'queued', now() - interval '10 seconds', now()),
  ('job-b1', 'st-direct-b', 'spooler', 'HP', 'Qw==', 'r3', 1, 'queued', now() - interval '30 seconds', now());
SET session_replication_role = DEFAULT;

SET LOCAL ROLE anon;
SELECT throws_ok($$ SELECT public.print_agent_claim_job('st-direct-a', 'wrong') $$, '42501', NULL, 'a wrong token is refused');
SELECT is((SELECT public.print_agent_claim_job('st-direct-a', 'token-a') ->> 'id'), 'job-a1', 'the station takes its oldest queued job');
SELECT is((SELECT public.print_agent_claim_job('st-direct-a', 'token-a') ->> 'id'), 'job-a2', 'the next claim takes the next one, never the same');
SELECT is((SELECT public.print_agent_claim_job('st-direct-a', 'token-a')), NULL::jsonb, 'then nothing: null');
RESET ROLE;
SELECT is((SELECT status FROM public.print_jobs WHERE id = 'job-b1'), 'queued', 'the other station''s job is untouched');
SELECT ok((SELECT last_seen_at > now() - interval '5 seconds' FROM public.print_stations WHERE id = 'st-direct-a'), 'the claim is the station''s heartbeat');

SET LOCAL ROLE anon;
SELECT throws_ok($$ SELECT public.print_agent_report_result('st-direct-b', 'token-b', 'job-a1', true, NULL, 12) $$, 'P0002', NULL, 'a station reports only its own jobs');
SELECT lives_ok($$ SELECT public.print_agent_report_result('st-direct-a', 'token-a', 'job-a1', true, NULL, 12) $$, 'the station reports a printed job');
RESET ROLE;
SELECT is((SELECT status || '|' || bytes FROM public.print_jobs WHERE id = 'job-a1'), 'done|12', 'saved as done, with its bytes');
SELECT ok(has_function_privilege('anon', 'public.print_agent_claim_job(text, text)', 'execute')
      AND has_function_privilege('anon', 'public.print_agent_report_result(text, text, text, boolean, text, integer)', 'execute'),
  'the agent calls them with the public key');

SELECT * FROM finish();
ROLLBACK;
