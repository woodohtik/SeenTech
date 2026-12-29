-- seen-assistant-speed-task.md, phase 2 item 2: one call at the start of an
-- assistant turn instead of three in a row (the shop, the owner's consent,
-- the day's message count). Same rules as before, in the same order:
--  * a shop with the assistant turned off is not counted;
--  * a shop whose owner has not turned it on for the active provider is not
--    counted (the last line decides, and it must name this provider);
--  * otherwise the day's count goes up by one -- the same counter
--    increment_assistant_usage() used -- with no daily limit too
--    (seen-assistant-admin-task.md, phase 1 item 9);
--  * only the server (service role) may call it.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/assistant_begin_turn_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(21);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial, assistant_enabled) VALUES
  ('ab700000-0000-4000-8000-000000000001', 'BT Shop',  'bt-1@example.invalid', 'ab600000-0000-4000-8000-0000000000a1', '0500018001', 'active', true, 'womens_tailoring', 'active', false, true),
  ('ab700000-0000-4000-8000-000000000002', 'BT Off',   'bt-2@example.invalid', 'ab600000-0000-4000-8000-0000000000a2', '0500018002', 'active', true, 'mens_tailoring',   'active', false, false),
  ('ab700000-0000-4000-8000-000000000003', 'BT Other', 'bt-3@example.invalid', 'ab600000-0000-4000-8000-0000000000a3', '0500018003', 'active', true, 'mens_tailoring',   'active', false, true);
SET session_replication_role = DEFAULT;

CREATE TEMP TABLE bt AS SELECT NULL::jsonb AS r;
CREATE FUNCTION pg_temp.turn(p_tenant text, p_provider text, p_limit int) RETURNS jsonb
  LANGUAGE sql AS $$ SELECT public.assistant_begin_turn(p_tenant, p_provider, p_limit) $$;
CREATE FUNCTION pg_temp.used(p_tenant text) RETURNS int
  LANGUAGE sql AS $$ SELECT COALESCE((SELECT message_count FROM public.assistant_usage_daily WHERE tenant_id = p_tenant AND usage_date = current_date), 0) $$;

-- No consent yet: the shop and its activity come back, nothing is counted.
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-000000000001', 'gemini', 200);
SELECT is((SELECT r->>'found' FROM bt), 'true', 'the shop is found');
SELECT is((SELECT r->>'vertical' FROM bt), 'womens_tailoring', 'its activity comes back');
SELECT is((SELECT r->>'assistant_enabled' FROM bt), 'true', 'its assistant switch comes back');
SELECT is((SELECT r->>'opted_in' FROM bt), 'false', 'no consent line: not turned on');
SELECT is(pg_temp.used('ab700000-0000-4000-8000-000000000001'), 0, 'and the message is not counted');

-- Consent for another company only.
INSERT INTO public.assistant_opt_in_events (tenant_id, enabled, provider, by_uid) VALUES ('ab700000-0000-4000-8000-000000000001', true, 'groq', 'ab600000-0000-4000-8000-0000000000a1');
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-000000000001', 'gemini', 200);
SELECT is((SELECT r->>'opted_in' FROM bt), 'false', 'consent named another company: not turned on for this one');

-- Consent for this company: counted, once per turn, on the old counter.
INSERT INTO public.assistant_opt_in_events (tenant_id, enabled, provider, by_uid) VALUES ('ab700000-0000-4000-8000-000000000001', true, 'gemini', 'ab600000-0000-4000-8000-0000000000a1');
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-000000000001', 'gemini', 200);
SELECT is((SELECT r->>'opted_in' FROM bt), 'true', 'consent for this company: turned on');
SELECT is((SELECT (r->>'message_count')::int FROM bt), 1, 'the first message of the day is number 1');
SELECT is(public.increment_assistant_usage('ab700000-0000-4000-8000-000000000001'), 2, 'the old counter sees the same count');
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-000000000001', 'gemini', 200);
SELECT is((SELECT (r->>'message_count')::int FROM bt), 3, 'and the next turn continues from it');

-- No daily limit: turned on, and still counted (seen-assistant-admin-task.md, phase 1 item 9).
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-000000000001', 'gemini', 0);
SELECT is((SELECT r->>'opted_in' FROM bt), 'true', 'no limit: still turned on');
SELECT is((SELECT (r->>'message_count')::int FROM bt), 4, 'no limit: still counted');
SELECT is(pg_temp.used('ab700000-0000-4000-8000-000000000001'), 4, 'no limit: the counter moves');

-- The owner turned it off again: the last line decides.
INSERT INTO public.assistant_opt_in_events (tenant_id, enabled, provider, by_uid) VALUES ('ab700000-0000-4000-8000-000000000001', false, 'gemini', 'ab600000-0000-4000-8000-0000000000a1');
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-000000000001', 'gemini', 200);
SELECT is((SELECT r->>'opted_in' FROM bt), 'false', 'turned off after: not turned on');
SELECT is(pg_temp.used('ab700000-0000-4000-8000-000000000001'), 4, 'and not counted');

-- The shop's assistant switched off: not counted even with consent.
INSERT INTO public.assistant_opt_in_events (tenant_id, enabled, provider, by_uid) VALUES ('ab700000-0000-4000-8000-000000000002', true, 'gemini', 'ab600000-0000-4000-8000-0000000000a2');
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-000000000002', 'gemini', 200);
SELECT is((SELECT r->>'assistant_enabled' FROM bt), 'false', 'a shop with the assistant switched off says so');
SELECT is(pg_temp.used('ab700000-0000-4000-8000-000000000002'), 0, 'and is not counted');

-- No provider set: never turned on.
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-000000000003', '', 200);
SELECT is((SELECT r->>'opted_in' FROM bt), 'false', 'no active provider: not turned on');

-- An unknown shop.
UPDATE bt SET r = pg_temp.turn('ab700000-0000-4000-8000-0000000000ff', 'gemini', 200);
SELECT is((SELECT r->>'found' FROM bt), 'false', 'an unknown shop is not found');

-- Only the server.
SET LOCAL ROLE anon;
SELECT throws_ok($$SELECT public.assistant_begin_turn('ab700000-0000-4000-8000-000000000001', 'gemini', 200)$$, '42501', NULL, 'a visitor cannot call it');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT throws_ok($$SELECT public.assistant_begin_turn('ab700000-0000-4000-8000-000000000001', 'gemini', 200)$$, '42501', NULL, 'nor a signed-in person');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
