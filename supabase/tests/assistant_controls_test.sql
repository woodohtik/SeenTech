-- seen-assistant-admin-task.md, phase 3 (20270323000000_assistant_controls.sql): the switches, the budget, the log.
--  * the switches start as today: adding an item and Excel on, voice off at 120 seconds; the budget empty, «alert».
--  * the limits hold in the table, whatever a client sends: 10 to 120 seconds, a model name, a budget above 0.
--  * the change log keeps a field's before and after and nothing long; neither the log nor the reads are open to
--    a signed-in user or anonymous (criterion 8: no key, question or reply text in them -- the columns are read).
--  * assistant_month_cost(): this Riyadh month's cost goes up by exactly a new call's cost.
--  * assistant_reconsent_count(provider): the shops whose owner agreed to another provider.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/assistant_controls_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(22);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial, assistant_enabled) VALUES
  ('ac100000-0000-4000-8000-000000000001', 'AC Shop One', 'ac-1@example.invalid', NULL, '0500019201', 'active', true, 'mens_tailoring', 'active', false, true),
  ('ac100000-0000-4000-8000-000000000002', 'AC Shop Two', 'ac-2@example.invalid', NULL, '0500019202', 'active', true, 'mens_tailoring', 'active', false, true),
  ('ac100000-0000-4000-8000-000000000003', 'AC Shop Three', 'ac-3@example.invalid', NULL, '0500019203', 'active', true, 'mens_tailoring', 'active', false, false);
SET session_replication_role = DEFAULT;

-- 1-7: the new settings start as the platform runs today.
SELECT is((SELECT tool_add_item FROM assistant_settings WHERE id = 'global'), true, 'adding an item by talking starts on');
SELECT is((SELECT tool_excel_import FROM assistant_settings WHERE id = 'global'), true, 'adding from Excel starts on');
SELECT is((SELECT voice_enabled FROM assistant_settings WHERE id = 'global'), false, 'voice messages start off');
SELECT is((SELECT voice_max_seconds FROM assistant_settings WHERE id = 'global'), 120, 'the longest recording starts at two minutes');
SELECT is((SELECT voice_model FROM assistant_settings WHERE id = 'global'), NULL, 'the voice model starts as Salem''s own');
SELECT is((SELECT monthly_budget_sar FROM assistant_settings WHERE id = 'global'), NULL, 'the budget starts empty (founder question 5)');
SELECT is((SELECT budget_action FROM assistant_settings WHERE id = 'global'), 'alert', 'reaching it alerts only, by default');

-- 8-12: the table refuses what the page would never send.
SELECT throws_ok($$UPDATE assistant_settings SET voice_max_seconds = 9 WHERE id = 'global'$$, '23514', NULL, 'a recording under 10 seconds is refused');
SELECT throws_ok($$UPDATE assistant_settings SET voice_max_seconds = 121 WHERE id = 'global'$$, '23514', NULL, 'a recording over 120 seconds is refused');
SELECT throws_ok($$UPDATE assistant_settings SET voice_model = 'a model; drop' WHERE id = 'global'$$, '23514', NULL, 'a voice model that is not a model name is refused');
SELECT throws_ok($$UPDATE assistant_settings SET monthly_budget_sar = 0 WHERE id = 'global'$$, '23514', NULL, 'a budget of 0 is refused: empty means none');
SELECT throws_ok($$UPDATE assistant_settings SET budget_action = 'pause' WHERE id = 'global'$$, '23514', NULL, 'reaching it alerts or stops, nothing else');

-- 13-15: the log keeps short values; a key's line has none.
INSERT INTO assistant_settings_changes (changed_by, field, old_value, new_value) VALUES ('ac@example.invalid', 'daily_message_limit', '100', '200');
INSERT INTO assistant_settings_changes (changed_by, field) VALUES ('ac@example.invalid', 'api_key:gemini');
SELECT is((SELECT new_value FROM assistant_settings_changes WHERE field = 'daily_message_limit' ORDER BY id DESC LIMIT 1), '200', 'a change keeps its after');
SELECT throws_ok($$INSERT INTO assistant_settings_changes (field, new_value) VALUES ('system_prompt', repeat('x', 201))$$, '23514', NULL, 'a long text is never copied into the log');
SELECT is(
  (SELECT array_agg(column_name::text ORDER BY column_name::text) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'assistant_settings_changes'),
  ARRAY['changed_at', 'changed_by', 'field', 'id', 'new_value', 'old_value'],
  'the log has no column for a key, a question or a reply (criterion 8)');

-- 16-18: neither the log nor the reads are open to a signed-in user or anonymous.
SELECT ok(NOT has_table_privilege('authenticated', 'public.assistant_settings_changes', 'SELECT'), 'a signed-in user cannot read the log');
SELECT ok(NOT has_function_privilege('authenticated', 'public.assistant_month_cost()', 'EXECUTE'), 'a signed-in user cannot read the month''s cost');
SELECT ok(NOT has_function_privilege('anon', 'public.assistant_reconsent_count(text)', 'EXECUTE'), 'anonymous cannot count the consents');

-- 19-20: the month's cost goes up by a new call's cost, and nothing else.
CREATE TEMP TABLE ac_before AS SELECT (assistant_month_cost() ->> 'cost_usd')::numeric AS cost;
SELECT public.record_assistant_usage(jsonb_build_object('id', 'ac900000-0000-4000-8000-000000000001', 'created_at', now(),
  'tenant_id', 'ac100000-0000-4000-8000-000000000001', 'kind', 'chat', 'provider', 'gemini', 'model', 'gemini-3.5-flash-lite',
  'input_tokens', 5400, 'cached_tokens', 3600, 'output_tokens', 260, 'status', 'ok'));
SELECT is((assistant_month_cost() ->> 'cost_usd')::numeric - (SELECT cost FROM ac_before), 0.002378::numeric, 'the month''s cost goes up by the call''s cost (criterion 2)');
SELECT is((assistant_month_cost() ->> 'month')::date, date_trunc('month', now() AT TIME ZONE 'Asia/Riyadh')::date, 'the month is Riyadh''s');

-- 21-22: who is asked again when the provider changes.
CREATE TEMP TABLE ac_counts AS SELECT assistant_reconsent_count('ac-new-provider') AS before_new, assistant_reconsent_count('gemini') AS before_gemini;
INSERT INTO assistant_opt_in_events (tenant_id, enabled, provider, by_uid) VALUES
  ('ac100000-0000-4000-8000-000000000001', true, 'gemini', 'ac-owner-1'),           -- agreed to gemini
  ('ac100000-0000-4000-8000-000000000002', true, 'gemini', 'ac-owner-2'),
  ('ac100000-0000-4000-8000-000000000002', false, 'gemini', 'ac-owner-2'),          -- then turned it off: not asked
  ('ac100000-0000-4000-8000-000000000003', true, 'gemini', 'ac-owner-3');           -- Salem off for the shop: not asked
SELECT is(assistant_reconsent_count('ac-new-provider') - (SELECT before_new FROM ac_counts), 1, 'moving to another provider asks the one shop that agreed again');
SELECT is(assistant_reconsent_count('gemini') - (SELECT before_gemini FROM ac_counts), 0, 'staying on the same provider asks nobody');

SELECT * FROM finish();
ROLLBACK;
