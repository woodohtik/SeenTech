-- seen-vercel-usage-print-agent-task.md, phase 1 (item 4): the print
-- relay's clean-up moves from a 30-second timer inside the Vercel function to
-- print_relay_sweep(), run by pg_cron every minute -- the same rules.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/print_relay_sweep_test.sql
BEGIN;
SELECT plan(7);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test) VALUES
  ('a0400000-0000-4000-8000-000000000001', 'Print Shop', 'prs-shop@example.invalid', '0500018001', 'active', true);
INSERT INTO public.print_stations (id, tenant_id, agent_token, client_token, hostname, platform, agent_version, printers, last_seen_at) VALUES
  ('b0400000-0000-4000-8000-000000000001', 'a0400000-0000-4000-8000-000000000001', 'tok-1', 'cli-1', 'live', 'win32', '1', '[]', now()),
  ('b0400000-0000-4000-8000-000000000002', 'a0400000-0000-4000-8000-000000000001', 'tok-2', 'cli-2', 'gone', 'win32', '1', '[]', now() - interval '15 days');
INSERT INTO public.print_jobs (id, station_id, target, data_base64, doc_name, copies, status, created_at, updated_at) VALUES
  ('c0400000-0000-4000-8000-000000000001', 'b0400000-0000-4000-8000-000000000001', 'agent', 'QQ==', 'r', 1, 'done',   now() - interval '1 hour', now() - interval '11 minutes'),
  ('c0400000-0000-4000-8000-000000000002', 'b0400000-0000-4000-8000-000000000001', 'agent', 'QQ==', 'r', 1, 'done',   now(), now()),
  ('c0400000-0000-4000-8000-000000000003', 'b0400000-0000-4000-8000-000000000001', 'agent', 'QQ==', 'r', 1, 'sent',   now() - interval '5 minutes', now() - interval '3 minutes'),
  ('c0400000-0000-4000-8000-000000000004', 'b0400000-0000-4000-8000-000000000001', 'agent', 'QQ==', 'r', 1, 'queued', now() - interval '31 minutes', now() - interval '31 minutes'),
  ('c0400000-0000-4000-8000-000000000005', 'b0400000-0000-4000-8000-000000000001', 'agent', 'QQ==', 'r', 1, 'queued', now(), now());
SET session_replication_role = DEFAULT;

SELECT public.print_relay_sweep();

SELECT ok(NOT EXISTS (SELECT 1 FROM public.print_jobs WHERE id = 'c0400000-0000-4000-8000-000000000001'), 'a finished job older than 10 minutes is deleted');
SELECT ok(EXISTS (SELECT 1 FROM public.print_jobs WHERE id = 'c0400000-0000-4000-8000-000000000002'), 'a fresh one stays');
SELECT is((SELECT status FROM public.print_jobs WHERE id = 'c0400000-0000-4000-8000-000000000003'), 'failed', 'a job sent and unconfirmed for 2 minutes fails');
SELECT is((SELECT status FROM public.print_jobs WHERE id = 'c0400000-0000-4000-8000-000000000004'), 'failed', 'a job queued for 30 minutes fails');
SELECT is((SELECT status FROM public.print_jobs WHERE id = 'c0400000-0000-4000-8000-000000000005'), 'queued', 'a fresh queued job waits');
SELECT is((SELECT count(*) FROM public.print_stations WHERE tenant_id = 'a0400000-0000-4000-8000-000000000001'), 1::bigint, 'a station unseen for 14 days is deleted');
SELECT ok(NOT has_function_privilege('anon', 'public.print_relay_sweep()', 'execute')
      AND NOT has_function_privilege('authenticated', 'public.print_relay_sweep()', 'execute'), 'nobody calls it but the database');

SELECT * FROM finish();
ROLLBACK;
