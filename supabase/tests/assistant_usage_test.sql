-- seen-assistant-admin-task.md, phase 1 (measuring): every call to an AI provider leaves one line of numbers
-- (tokens, time, cost) and adds to the day's total, in one step. Prices are kept by date, so a new price never
-- changes the past. A model with no price costs «unknown» (null), never 0. No text in any of it.
-- The day's message count goes up with no limit too, and a shop may have its own limit, which its owner cannot set.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/assistant_usage_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(30);

CREATE TEMP TABLE test_output (seq INT GENERATED ALWAYS AS IDENTITY, line TEXT);
GRANT INSERT, SELECT ON test_output TO authenticated, anon;

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial, assistant_enabled) VALUES
  ('ad700000-0000-4000-8000-000000000001', 'AU Shop',  'au-1@example.invalid', 'ad600000-0000-4000-8000-0000000000a1', '0500019001', 'active', true, 'mens_tailoring', 'active', false, true),
  ('ad700000-0000-4000-8000-000000000002', 'AU Gone',  'au-2@example.invalid', 'ad600000-0000-4000-8000-0000000000a2', '0500019002', 'active', true, 'mens_tailoring', 'active', false, true);
INSERT INTO public.users (id, email) VALUES ('ad600000-0000-4000-8000-0000000000a1', 'au-owner@example.invalid');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status)
VALUES ('ad800000-0000-4000-8000-000000000001', 'ad700000-0000-4000-8000-000000000001', 'ad600000-0000-4000-8000-0000000000a1', 'AU Owner', 'au-owner-staff@example.invalid', 'owner', 'active');
SET session_replication_role = DEFAULT;

CREATE FUNCTION pg_temp.rec(p jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT public.record_assistant_usage(p) $$;
CREATE FUNCTION pg_temp.ev(p_id text) RETURNS public.assistant_usage_events LANGUAGE sql AS $$ SELECT * FROM public.assistant_usage_events WHERE id = p_id::uuid $$;

-- The prices the migration plants, from ai.google.dev/pricing.
INSERT INTO test_output (line) SELECT is((SELECT count(*)::int FROM public.assistant_model_prices WHERE provider = 'gemini' AND model IN ('gemini-3.5-flash-lite', 'gemini-3.6-flash')), 3, 'three prices planted: flash-lite, and 3.6 flash before and from 1 January');

-- Criterion 2: 5,400 in, 3,600 from the cache, 260 out on gemini-3.5-flash-lite = 0.002378 dollars.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000001', 'created_at', '2026-12-29T10:00:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000001', 'kind', 'chat', 'channel', 'app', 'provider', 'gemini', 'model', 'gemini-3.5-flash-lite',
  'input_tokens', 5400, 'cached_tokens', 3600, 'output_tokens', 260, 'reasoning_tokens', 40, 'steps', 2, 'first_ms', 900, 'total_ms', 2100, 'status', 'ok'));
INSERT INTO test_output (line) SELECT is((pg_temp.ev('ad900000-0000-4000-8000-000000000001')).cost_usd, 0.002378::numeric, 'the fixed example costs 0.002378 dollars');
INSERT INTO test_output (line) SELECT ok((pg_temp.ev('ad900000-0000-4000-8000-000000000001')).price_id IS NOT NULL, 'and keeps the price it used');

-- Written twice with the same id (a retry): one line, counted once.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000001', 'created_at', '2026-12-29T10:00:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000001', 'kind', 'chat', 'channel', 'app', 'provider', 'gemini', 'model', 'gemini-3.5-flash-lite',
  'input_tokens', 5400, 'cached_tokens', 3600, 'output_tokens', 260, 'status', 'ok'));
INSERT INTO test_output (line) SELECT is((SELECT count(*)::int FROM public.assistant_usage_events WHERE id = 'ad900000-0000-4000-8000-000000000001'), 1, 'the same id twice: one line');
INSERT INTO test_output (line) SELECT is((SELECT calls FROM public.assistant_usage_rollup WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001' AND day = '2026-12-29' AND model = 'gemini-3.5-flash-lite'), 1, 'and one call in the day''s total');

-- A second call the same day: the day's total is the sum of the lines.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000002', 'created_at', '2026-12-29T11:00:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000001', 'kind', 'chat', 'channel', 'app', 'provider', 'gemini', 'model', 'gemini-3.5-flash-lite',
  'input_tokens', 1000, 'cached_tokens', 0, 'output_tokens', 100, 'status', 'ok'));
INSERT INTO test_output (line) SELECT is(
  (SELECT cost_usd FROM public.assistant_usage_rollup WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001' AND day = '2026-12-29' AND model = 'gemini-3.5-flash-lite'),
  (SELECT sum(cost_usd) FROM public.assistant_usage_events WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001' AND model = 'gemini-3.5-flash-lite'),
  'the day''s cost = the sum of its lines');
INSERT INTO test_output (line) SELECT is(
  (SELECT input_tokens + cached_tokens + output_tokens FROM public.assistant_usage_rollup WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001' AND day = '2026-12-29' AND model = 'gemini-3.5-flash-lite'),
  10360::bigint, 'and its tokens too');

-- Criterion 3: gemini-3.6-flash on 31 December and on 1 January (Riyadh days), each at its own price.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000003', 'created_at', '2026-12-31T20:00:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000001', 'kind', 'chat', 'provider', 'gemini', 'model', 'gemini-3.6-flash',
  'input_tokens', 1000000, 'cached_tokens', 0, 'output_tokens', 0, 'status', 'ok'));
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000004', 'created_at', '2026-12-31T21:30:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000001', 'kind', 'chat', 'provider', 'gemini', 'model', 'gemini-3.6-flash',
  'input_tokens', 1000000, 'cached_tokens', 0, 'output_tokens', 0, 'status', 'ok'));
INSERT INTO test_output (line) SELECT is((pg_temp.ev('ad900000-0000-4000-8000-000000000003')).cost_usd, 0.75::numeric, '31 December, 11 at night in Riyadh: the old price');
INSERT INTO test_output (line) SELECT is((pg_temp.ev('ad900000-0000-4000-8000-000000000004')).cost_usd, 1.50::numeric, '1 January, after midnight in Riyadh: the new price');
INSERT INTO test_output (line) SELECT is((SELECT count(*)::int FROM public.assistant_usage_rollup WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001' AND model = 'gemini-3.6-flash'), 2, 'two Riyadh days, two lines in the day''s totals');

-- A price in use is never changed or deleted: a new line is added instead.
INSERT INTO test_output (line) SELECT throws_ok(
  $$UPDATE public.assistant_model_prices SET input_usd = 9 WHERE model = 'gemini-3.5-flash-lite'$$, 'P0001', NULL, 'a price already used cannot be changed');
INSERT INTO test_output (line) SELECT throws_ok(
  $$DELETE FROM public.assistant_model_prices WHERE model = 'gemini-3.5-flash-lite'$$, 'P0001', NULL, 'nor deleted');
INSERT INTO test_output (line) SELECT throws_ok(
  $$INSERT INTO public.assistant_model_prices (provider, model, effective_from, input_usd, output_usd) VALUES ('gemini', 'gemini-3.5-flash-lite', '2026-07-20', 1, 1)$$,
  '23505', NULL, 'one price per model and day');

-- Criterion 6: a model with no price: cost unknown (null), not 0, and the day's total says so.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000005', 'created_at', '2026-12-29T12:00:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000001', 'kind', 'chat', 'provider', 'openai', 'model', 'gpt-unpriced',
  'input_tokens', 100, 'cached_tokens', 0, 'output_tokens', 10, 'status', 'ok'));
INSERT INTO test_output (line) SELECT ok((pg_temp.ev('ad900000-0000-4000-8000-000000000005')).cost_usd IS NULL, 'no price: the cost is unknown, not 0');
INSERT INTO test_output (line) SELECT is((SELECT unpriced_calls FROM public.assistant_usage_rollup WHERE model = 'gpt-unpriced'), 1, 'and the day''s total counts it as unpriced');

-- A failed call that returned no tokens: its line, with empty tokens, and no cost.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000006', 'created_at', '2026-12-29T13:00:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000001', 'kind', 'chat', 'provider', 'gemini', 'model', 'gemini-3.5-flash-lite', 'total_ms', 300, 'status', 'failed'));
INSERT INTO test_output (line) SELECT ok((pg_temp.ev('ad900000-0000-4000-8000-000000000006')).input_tokens IS NULL, 'failed with no tokens: the tokens stay empty');
INSERT INTO test_output (line) SELECT is((pg_temp.ev('ad900000-0000-4000-8000-000000000006')).cost_usd, 0::numeric, 'and it cost nothing');
INSERT INTO test_output (line) SELECT is((SELECT failed_calls FROM public.assistant_usage_rollup WHERE tenant_id = 'ad700000-0000-4000-8000-000000000001' AND day = '2026-12-29' AND model = 'gemini-3.5-flash-lite'), 1, 'the day''s total counts the failure');

-- The admin's own test, with no shop.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000007', 'kind', 'admin_test', 'provider', 'gemini', 'model', 'gemini-3.5-flash-lite',
  'input_tokens', 10, 'cached_tokens', 0, 'output_tokens', 5, 'status', 'ok'));
INSERT INTO test_output (line) SELECT is((SELECT kind FROM pg_temp.ev('ad900000-0000-4000-8000-000000000007')), 'admin_test', 'the admin''s test is a line too, with no shop');

-- A shop deleted: its lines stay, without it.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000008', 'created_at', '2026-12-29T14:00:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000002', 'kind', 'chat', 'provider', 'gemini', 'model', 'gemini-3.5-flash-lite',
  'input_tokens', 10, 'cached_tokens', 0, 'output_tokens', 5, 'status', 'ok'));
DELETE FROM public.tenants WHERE id = 'ad700000-0000-4000-8000-000000000002';
INSERT INTO test_output (line) SELECT ok((SELECT tenant_id IS NULL AND cost_usd > 0 FROM pg_temp.ev('ad900000-0000-4000-8000-000000000008')), 'a deleted shop: its line and cost stay');

-- Criterion 8: numbers only, no words.
INSERT INTO test_output (line) SELECT is(
  (SELECT array_agg(column_name::text ORDER BY column_name::text) FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'assistant_usage_events' AND data_type IN ('text', 'character varying', 'jsonb', 'json')),
  ARRAY['channel', 'kind', 'model', 'provider', 'status'], 'the only words in a line are its labels: no question, reply or key');

-- 13 months of lines; the day's totals stay.
SELECT pg_temp.rec(jsonb_build_object('id', 'ad900000-0000-4000-8000-000000000009', 'created_at', '2025-10-01T10:00:00Z',
  'tenant_id', 'ad700000-0000-4000-8000-000000000001', 'kind', 'chat', 'provider', 'gemini', 'model', 'gemini-3.5-flash-lite',
  'input_tokens', 10, 'cached_tokens', 0, 'output_tokens', 5, 'status', 'ok'));
SELECT public.cleanup_assistant_usage();
INSERT INTO test_output (line) SELECT is((SELECT count(*)::int FROM public.assistant_usage_events WHERE id = 'ad900000-0000-4000-8000-000000000009'), 0, 'a line older than 13 months goes');
INSERT INTO test_output (line) SELECT is((SELECT count(*)::int FROM public.assistant_usage_rollup WHERE day = '2025-10-01' AND tenant_id = 'ad700000-0000-4000-8000-000000000001'), 1, 'its day''s total stays');

-- Criterion 5: no daily limit, and the message is still counted; the shop's own limit comes first.
INSERT INTO public.assistant_opt_in_events (tenant_id, enabled, provider, by_uid) VALUES ('ad700000-0000-4000-8000-000000000001', true, 'gemini', 'ad600000-0000-4000-8000-0000000000a1');
INSERT INTO test_output (line) SELECT is((public.assistant_begin_turn('ad700000-0000-4000-8000-000000000001', 'gemini', 0)->>'message_count')::int, 1, 'no limit: the message is counted');
INSERT INTO test_output (line) SELECT is((public.assistant_begin_turn('ad700000-0000-4000-8000-000000000001', 'gemini', 200)->>'daily_limit')::int, 200, 'no limit of its own: the platform''s');
UPDATE public.tenants SET assistant_daily_limit = 5 WHERE id = 'ad700000-0000-4000-8000-000000000001';
INSERT INTO test_output (line) SELECT is((public.assistant_begin_turn('ad700000-0000-4000-8000-000000000001', 'gemini', 200)->>'daily_limit')::int, 5, 'its own limit comes first');

-- Its owner cannot set it.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"ad600000-0000-4000-8000-0000000000a1"}';
INSERT INTO test_output (line) SELECT throws_matching(
  $$ UPDATE public.tenants SET assistant_daily_limit = 1000 WHERE id = 'ad700000-0000-4000-8000-000000000001' $$,
  'يمكن للمالك تعديل بيانات الملف التجاري فقط', 'the owner cannot raise the shop''s own limit');
-- Locked: nobody signed in reads or writes any of it.
INSERT INTO test_output (line) SELECT throws_ok($$SELECT public.record_assistant_usage('{}'::jsonb)$$, '42501', NULL, 'a signed-in person cannot record');
INSERT INTO test_output (line) SELECT throws_ok($$SELECT count(*) FROM public.assistant_usage_events$$, '42501', NULL, 'nor read the lines');
INSERT INTO test_output (line) SELECT throws_ok($$SELECT count(*) FROM public.assistant_usage_rollup$$, '42501', NULL, 'nor the day''s totals');
RESET ROLE;

SELECT line FROM test_output ORDER BY seq;
SELECT * FROM finish();
ROLLBACK;
