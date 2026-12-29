-- seen-assistant-admin-task.md, phase 2 (20270322000000_assistant_analytics.sql): what the assistant centre reads.
--  * assistant_analytics(from, to, shop): the day's totals for the period, the messages, the time to the first word
--    and to the end (median and 95%), the ratings, the tools, the drafts, the shops, the prices, the bills -- one
--    call, for the server only. Its lines add up to the lines recorded (criterion 4).
--  * a shop's own daily limit is set by the super admin from the platform's edit (and logged); support cannot.
--  * the bills and the exchange rate are kept, for the server only.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/assistant_analytics_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(27);

CREATE TEMP TABLE test_output (seq INT GENERATED ALWAYS AS IDENTITY, line TEXT);
GRANT INSERT, SELECT ON test_output TO authenticated, anon;

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('ae000000-0000-4000-8000-0000000000f1', 'aa-super@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000f2', 'aa-support@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('ae000000-0000-4000-8000-0000000000f1', 'aa-super@example.invalid'),
  ('ae000000-0000-4000-8000-0000000000f2', 'aa-support@example.invalid');
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('ae000000-0000-4000-8000-0000000000f1', 'سوبر التحليل', 'aa-super@example.invalid', 'super_admin', true, false),
  ('ae000000-0000-4000-8000-0000000000f2', 'دعم التحليل', 'aa-support@example.invalid', 'support_tech', true, false);
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial, assistant_enabled) VALUES
  ('ae100000-0000-4000-8000-000000000001', 'AA Shop One', 'aa-1@example.invalid', NULL, '0500019101', 'active', true, 'mens_tailoring', 'active', false, true),
  ('ae100000-0000-4000-8000-000000000002', 'AA Shop Two', 'aa-2@example.invalid', NULL, '0500019102', 'active', true, 'mens_tailoring', 'active', false, false);
SET session_replication_role = DEFAULT;

CREATE FUNCTION pg_temp.rec(p_id text, p_at text, p_tenant text, p_kind text, p_in int, p_cached int, p_out int, p_first int, p_total int, p_status text)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.record_assistant_usage(jsonb_build_object('id', p_id, 'created_at', p_at, 'tenant_id', p_tenant, 'kind', p_kind,
    'provider', 'gemini', 'model', 'gemini-3.5-flash-lite', 'input_tokens', p_in, 'cached_tokens', p_cached, 'output_tokens', p_out,
    'first_ms', p_first, 'total_ms', p_total, 'status', p_status))
$$;
CREATE FUNCTION pg_temp.aa(p_tenant uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT public.assistant_analytics('2026-08-01', '2026-08-31', p_tenant) $$;

-- August 2026, before measuring began on staging: only these lines are in it.
SELECT pg_temp.rec('ae900000-0000-4000-8000-000000000001', '2026-08-10T09:00:00Z', 'ae100000-0000-4000-8000-000000000001', 'chat', 5400, 3600, 260, 800, 2000, 'ok');
SELECT pg_temp.rec('ae900000-0000-4000-8000-000000000002', '2026-08-10T10:00:00Z', 'ae100000-0000-4000-8000-000000000001', 'chat', 3000, 0, 100, 1200, 3000, 'ok');
SELECT pg_temp.rec('ae900000-0000-4000-8000-000000000003', '2026-08-11T10:00:00Z', 'ae100000-0000-4000-8000-000000000001', 'chat', 2000, 1000, 50, 1600, 4000, 'ok');
SELECT pg_temp.rec('ae900000-0000-4000-8000-000000000004', '2026-08-11T11:00:00Z', 'ae100000-0000-4000-8000-000000000001', 'chat', NULL, NULL, NULL, NULL, 500, 'failed');
SELECT pg_temp.rec('ae900000-0000-4000-8000-000000000005', '2026-08-12T11:00:00Z', 'ae100000-0000-4000-8000-000000000002', 'chat', 1000, 0, 20, 700, 1500, 'ok');
SELECT pg_temp.rec('ae900000-0000-4000-8000-000000000006', '2026-08-12T12:00:00Z', NULL, 'admin_test', 900, 0, 30, 600, 1000, 'ok');
-- A line from September is not in August.
SELECT pg_temp.rec('ae900000-0000-4000-8000-000000000007', '2026-09-01T09:00:00Z', 'ae100000-0000-4000-8000-000000000001', 'chat', 100, 0, 10, 500, 900, 'ok');

INSERT INTO public.assistant_usage_daily (tenant_id, usage_date, message_count) VALUES
  ('ae100000-0000-4000-8000-000000000001', '2026-08-10', 2), ('ae100000-0000-4000-8000-000000000001', '2026-08-11', 2),
  ('ae100000-0000-4000-8000-000000000002', '2026-08-12', 1);
INSERT INTO public.assistant_feedback (tenant_id, user_id, message_key, rating, created_at, updated_at) VALUES
  ('ae100000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-0000000000f1', 'aa-key-0001', 1, '2026-08-10T09:05:00Z', '2026-08-10T09:05:00Z'),
  ('ae100000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-0000000000f1', 'aa-key-0002', 1, '2026-08-10T10:05:00Z', '2026-08-10T10:05:00Z'),
  ('ae100000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-0000000000f1', 'aa-key-0003', -1, '2026-08-11T10:05:00Z', '2026-08-11T10:05:00Z');
INSERT INTO public.assistant_tool_calls (tenant_id, user_id, user_role, tool_name, params, denied, created_at) VALUES
  ('ae100000-0000-4000-8000-000000000001', 'u', 'owner', 'getSalesSummary', '{}', false, '2026-08-10T09:00:01Z'),
  ('ae100000-0000-4000-8000-000000000001', 'u', 'owner', 'getSalesSummary', '{}', false, '2026-08-10T10:00:01Z'),
  ('ae100000-0000-4000-8000-000000000001', 'u', 'cashier', 'getRevenueReport', '{}', true, '2026-08-10T10:00:02Z'),
  ('ae100000-0000-4000-8000-000000000001', 'u', 'owner', 'draftInventoryItem', '{}', false, '2026-08-11T10:00:01Z'),
  ('ae100000-0000-4000-8000-000000000001', 'u', 'owner', 'draftInventoryItem', '{}', false, '2026-08-11T10:01:01Z'),
  ('ae100000-0000-4000-8000-000000000001', 'u', 'owner', 'draftInventoryImport', '{}', false, '2026-08-11T10:02:01Z'),
  ('ae100000-0000-4000-8000-000000000001', 'u', 'owner', 'saveInventoryItem', '{"status":"saved"}', false, '2026-08-11T10:01:30Z'),
  ('ae100000-0000-4000-8000-000000000001', 'u', 'owner', 'saveInventoryImport', '{"status":"cancelled"}', false, '2026-08-11T10:02:30Z');

-- One shop, August.
INSERT INTO test_output (line) SELECT is(jsonb_array_length(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'rows'), 2,
  'one shop: a line of the day''s totals for each day it used Salem (10 and 11 August)');
INSERT INTO test_output (line) SELECT is(
  (SELECT sum((r ->> 'cost_usd')::numeric) FROM jsonb_array_elements(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'rows') r),
  (SELECT sum(cost_usd) FROM public.assistant_usage_events WHERE tenant_id = 'ae100000-0000-4000-8000-000000000001' AND created_at < '2026-09-01'),
  'criterion 4: the cost of its lines = the sum of the calls recorded');
INSERT INTO test_output (line) SELECT is(
  (SELECT sum((r ->> 'calls')::int)::int FROM jsonb_array_elements(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'rows') r), 4,
  'and its calls, the failed one too');
INSERT INTO test_output (line) SELECT is(
  (SELECT sum((r ->> 'failed_calls')::int)::int FROM jsonb_array_elements(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'rows') r), 1, 'one of them failed');
INSERT INTO test_output (line) SELECT is(
  (SELECT r ->> 'tenant_name' FROM jsonb_array_elements(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'rows') r LIMIT 1), 'AA Shop One', 'each line with its shop''s name');
INSERT INTO test_output (line) SELECT is(
  (SELECT sum((m ->> 'count')::int)::int FROM jsonb_array_elements(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'messages') m), 4,
  'the messages, from the day''s counter');

-- Time: the replies that worked, median and 95%.
INSERT INTO test_output (line) SELECT is((pg_temp.aa('ae100000-0000-4000-8000-000000000001') #>> '{latency,n}')::int, 3, 'time: the three replies that worked');
INSERT INTO test_output (line) SELECT is((pg_temp.aa('ae100000-0000-4000-8000-000000000001') #>> '{latency,first_p50}')::numeric, 1200::numeric, 'first word: the median');
INSERT INTO test_output (line) SELECT is((pg_temp.aa('ae100000-0000-4000-8000-000000000001') #>> '{latency,total_p95}')::numeric, 3900::numeric, 'the whole reply: 95% under 3.9 seconds');

-- Ratings, tools, drafts.
INSERT INTO test_output (line) SELECT is(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'feedback', '{"up": 2, "down": 1}'::jsonb, 'two helpful and one not');
INSERT INTO test_output (line) SELECT is(
  (SELECT t FROM jsonb_array_elements(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'tools') t WHERE t ->> 'name' = 'getSalesSummary'),
  '{"name": "getSalesSummary", "calls": 2, "denied": 0}'::jsonb, 'the tools, how many times each');
INSERT INTO test_output (line) SELECT is(
  (SELECT (t ->> 'denied')::int FROM jsonb_array_elements(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'tools') t WHERE t ->> 'name' = 'getRevenueReport'), 1,
  'a call refused for the role is counted apart');
INSERT INTO test_output (line) SELECT is(pg_temp.aa('ae100000-0000-4000-8000-000000000001') -> 'drafts', '{"offered": 3, "saved": 1, "cancelled": 1}'::jsonb,
  'the drafts: three shown, one saved, one cancelled');

-- Every shop: the platform's own tests are in the totals; the other shop too.
INSERT INTO test_output (line) SELECT is(
  (SELECT sum((r ->> 'calls')::int)::int FROM jsonb_array_elements(pg_temp.aa(NULL) -> 'rows') r), 6, 'every shop: all six calls of August, the admin''s test too');
INSERT INTO test_output (line) SELECT is(
  (SELECT sum((r ->> 'cost_usd')::numeric) FROM jsonb_array_elements(pg_temp.aa(NULL) -> 'rows') r),
  (SELECT sum(cost_usd) FROM public.assistant_usage_events WHERE created_at >= '2026-08-01' AND created_at < '2026-09-01'),
  'and its cost = the sum of all the calls');
INSERT INTO test_output (line) SELECT is(
  (SELECT s ->> 'opted_in' FROM jsonb_array_elements(pg_temp.aa(NULL) -> 'shops') s WHERE s ->> 'id' = 'ae100000-0000-4000-8000-000000000002'), 'false',
  'the shops: each with its switch and its owner''s consent');
INSERT INTO test_output (line) SELECT ok(
  (SELECT bool_and(p ? 'used') FROM jsonb_array_elements(pg_temp.aa(NULL) -> 'prices') p), 'the prices, each saying whether a call used it');
INSERT INTO test_output (line) SELECT is((pg_temp.aa(NULL) #>> '{settings,usd_to_sar}')::numeric, 3.75::numeric, 'the exchange rate: 3.75 to begin with');

-- The bill: our own cost for the month next to it.
INSERT INTO public.assistant_provider_bills (month, provider, amount_usd, entered_by) VALUES ('2026-08-01', 'gemini', 0.01, 'aa-super');
INSERT INTO test_output (line) SELECT is(
  (SELECT (m ->> 'cost_usd')::numeric FROM jsonb_array_elements(pg_temp.aa(NULL) -> 'monthly') m WHERE m ->> 'month' = '2026-08-01' AND m ->> 'provider' = 'gemini'),
  (SELECT sum(cost_usd) FROM public.assistant_usage_events WHERE created_at >= '2026-08-01' AND created_at < '2026-09-01'),
  'our cost of August, to put next to Google''s bill');
INSERT INTO test_output (line) SELECT throws_ok($$INSERT INTO public.assistant_provider_bills (month, provider, amount_usd) VALUES ('2026-08-15', 'gemini', 1)$$, '23514', NULL,
  'a bill is for a month (its first day)');

-- Refused: a period the wrong way round, and anyone but the server.
INSERT INTO test_output (line) SELECT throws_ok($$SELECT public.assistant_analytics('2026-08-31', '2026-08-01', NULL)$$, '22023', NULL, 'a period that ends before it begins');

-- A shop's own limit: the super admin, from the platform's edit, and it is logged.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"ae000000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
INSERT INTO test_output (line) SELECT throws_ok($$SELECT public.assistant_analytics('2026-08-01', '2026-08-31', NULL)$$, '42501', NULL, 'not even the super admin from the browser: the server only');
INSERT INTO test_output (line) SELECT throws_ok($$SELECT * FROM public.assistant_provider_bills$$, '42501', NULL, 'the bills: the server only');
INSERT INTO test_output (line) SELECT is((public.admin_update_tenant_profile('ae100000-0000-4000-8000-000000000001', '{"assistant_daily_limit": 5}'::jsonb)).assistant_daily_limit, 5,
  'the super admin sets a shop''s own daily limit');
INSERT INTO test_output (line) SELECT throws_ok($$SELECT public.admin_update_tenant_profile('ae100000-0000-4000-8000-000000000001', '{"assistant_daily_limit": -1}'::jsonb)$$, '22023', NULL,
  'not below 0');
SELECT set_config('request.jwt.claims', '{"sub":"ae000000-0000-4000-8000-0000000000f2","role":"authenticated","aal":"aal1"}', true);
INSERT INTO test_output (line) SELECT throws_ok($$SELECT public.admin_update_tenant_profile('ae100000-0000-4000-8000-000000000001', '{"assistant_daily_limit": 50}'::jsonb)$$, '42501', NULL,
  'support cannot');
RESET ROLE;
INSERT INTO test_output (line) SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE target_tenant_id = 'ae100000-0000-4000-8000-000000000001' AND action = 'tenant_profile_updated'
  AND metadata #> '{changes,assistant_daily_limit}' = '{"old": null, "new": 5}'::jsonb), 'and the change is in the shop''s audit line, before and after');

SELECT line FROM test_output ORDER BY seq;
SELECT * FROM finish();
ROLLBACK;
