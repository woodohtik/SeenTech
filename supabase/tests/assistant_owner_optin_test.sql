-- seen-legal-final-decisions-2026-12-07.md, phase 2 item 1 (decision 15;
-- 20270217000002_assistant_owner_optin_partner_terms.sql):
--  * a shop has no "on" until its owner says so -- every shop starts locked;
--  * only the owner turns the assistant on or off: not a cashier, not a
--    stranger, not the platform's staff;
--  * each turning on and off is recorded: the provider named, who, and when;
--  * an employee who unlocked the owner's device by PIN is not the owner
--    (20270217000003_assistant_optin_not_by_pin_switch.sql);
--  * a referral partner's agreement to the terms is recorded on their row.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/assistant_owner_optin_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(23);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('ae600000-0000-4000-8000-0000000000a1', 'ao-owner@example.invalid'),
  ('ae600000-0000-4000-8000-0000000000a2', 'ao-cashier@example.invalid'),
  ('ae600000-0000-4000-8000-0000000000b1', 'ao-partner@example.invalid'),
  ('ae600000-0000-4000-8000-0000000000f1', 'ao-admin@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('ae600000-0000-4000-8000-0000000000a1', 'ao-owner@example.invalid'),
  ('ae600000-0000-4000-8000-0000000000a2', 'ao-cashier@example.invalid'),
  ('ae600000-0000-4000-8000-0000000000f1', 'ao-admin@example.invalid');
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('ae600000-0000-4000-8000-0000000000f1', 'Admin', 'ao-admin@example.invalid', 'super_admin', true, false);
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial) VALUES
  ('ae700000-0000-4000-8000-000000000001', 'AO Shop',  'ao-owner@example.invalid', 'ae600000-0000-4000-8000-0000000000a1', '0500017001', 'active', true, 'mens_tailoring', 'active', false),
  ('ae700000-0000-4000-8000-000000000002', 'AO Other', 'ao-other@example.invalid', 'ae600000-0000-4000-8000-0000000000ee', '0500017002', 'active', true, 'mens_tailoring', 'active', false);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('ae800000-0000-4000-8000-000000000001', 'ae700000-0000-4000-8000-000000000001', 'ae600000-0000-4000-8000-0000000000a1', 'O', 'ao-owner@example.invalid', 'owner', 'active'),
  ('ae800000-0000-4000-8000-000000000002', 'ae700000-0000-4000-8000-000000000001', 'ae600000-0000-4000-8000-0000000000a2', 'C', 'ao-cashier@example.invalid', 'cashier', 'active');
INSERT INTO public.referral_partners (id, uid, name, email, phone, referral_code, status) VALUES
  ('ae900000-0000-4000-8000-0000000000b1', 'ae600000-0000-4000-8000-0000000000b1', 'P', 'ao-partner@example.invalid', '0500017101', 'PEEEEE1', 'active');
INSERT INTO public.staff_acting_sessions (token_hash, tenant_id, auth_uid, staff_id, expires_at) VALUES
  (encode(sha256(convert_to('ao-cashier-token', 'UTF8')), 'hex'), 'ae700000-0000-4000-8000-000000000001', 'ae600000-0000-4000-8000-0000000000a1', 'ae800000-0000-4000-8000-000000000002', now() + interval '1 hour'),
  (encode(sha256(convert_to('ao-owner-token', 'UTF8')), 'hex'),   'ae700000-0000-4000-8000-000000000001', 'ae600000-0000-4000-8000-0000000000a1', 'ae800000-0000-4000-8000-000000000001', now() + interval '1 hour');
SET session_replication_role = DEFAULT;
UPDATE public.assistant_settings SET active_provider = 'openai' WHERE id = 'global';

SELECT is((SELECT count(*)::int FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001'), 0, 'a shop starts with no "on": the assistant is locked for it');

-- A cashier of the shop: refused.
SELECT set_config('request.jwt.claims', '{"sub":"ae600000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok('SELECT public.set_assistant_opt_in(true)', '42501', NULL, 'a cashier cannot turn the assistant on');
SELECT throws_ok($$INSERT INTO public.assistant_opt_in_events (tenant_id, enabled, provider, by_uid) VALUES ('ae700000-0000-4000-8000-000000000001', true, 'openai', 'x')$$, '42501', NULL, 'nor write the record by hand');
RESET ROLE;

-- The platform's admin, and someone with no shop: refused.
SELECT set_config('request.jwt.claims', '{"sub":"ae600000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok('SELECT public.set_assistant_opt_in(true)', '42501', NULL, 'the platform admin cannot turn it on for a shop');
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"ae600000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok('SELECT public.set_assistant_opt_in(true)', '42501', NULL, 'nor someone who has no shop');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001'), 0, 'nothing was recorded by the refused tries');

-- The owner turns it on.
SELECT set_config('request.jwt.claims', '{"sub":"ae600000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok('SELECT public.set_assistant_opt_in(true)', 'the owner turns the assistant on');
SELECT is((SELECT count(*)::int FROM public.assistant_opt_in_events), 1, 'and reads their own shop''s record, no other shop''s');
RESET ROLE;
SELECT is((SELECT enabled FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001' ORDER BY id DESC LIMIT 1), true, 'the record says on');
SELECT is((SELECT provider FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001' ORDER BY id DESC LIMIT 1), 'openai', 'the provider the notice named');
SELECT is((SELECT by_uid FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001' ORDER BY id DESC LIMIT 1), 'ae600000-0000-4000-8000-0000000000a1', 'who');
SELECT ok((SELECT at > now() - interval '1 minute' FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001' ORDER BY id DESC LIMIT 1), 'and when');
SELECT is((SELECT count(*)::int FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000002'), 0, 'another shop is still locked');

-- The owner turns it off: a second line, the first one stays.
SET LOCAL ROLE authenticated;
SELECT lives_ok('SELECT public.set_assistant_opt_in(false)', 'the owner turns it off at any time');
RESET ROLE;
SELECT is((SELECT enabled FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001' ORDER BY id DESC LIMIT 1), false, 'the last line says off');
SELECT is((SELECT count(*)::int FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001'), 2, 'and the line of the turning on is kept');

-- The owner's device, unlocked by a cashier's PIN: the request carries the owner's
-- account, but the person is the cashier. Refused, and so is a token that is not valid.
SELECT set_config('request.headers', '{"x-seen-acting-staff":"ao-cashier-token"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok('SELECT public.set_assistant_opt_in(true)', '42501', NULL, 'a cashier who unlocked the owner''s device by PIN cannot turn it on');
RESET ROLE;
SELECT set_config('request.headers', '{"x-seen-acting-staff":"no-such-token"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok('SELECT public.set_assistant_opt_in(true)', '42501', NULL, 'nor a PIN session that is not valid');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.assistant_opt_in_events WHERE tenant_id = 'ae700000-0000-4000-8000-000000000001'), 2, 'nothing was recorded by them');
-- The owner under their own PIN is still the owner.
SELECT set_config('request.headers', '{"x-seen-acting-staff":"ao-owner-token"}', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok('SELECT public.set_assistant_opt_in(true)', 'the owner under their own PIN turns it on');
RESET ROLE;
SELECT set_config('request.headers', '', true);

-- The partner's agreement.
SELECT set_config('request.jwt.claims', '{"sub":"ae600000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok($$SELECT public.accept_partner_legal_terms('2026-12-07', '2026-12-07')$$, 'a partner''s agreement is recorded');
RESET ROLE;
SELECT is((SELECT terms_version || '/' || privacy_version FROM public.referral_partners WHERE id = 'ae900000-0000-4000-8000-0000000000b1'), '2026-12-07/2026-12-07', 'with the versions agreed to');
SELECT ok((SELECT legal_accepted_at > now() - interval '1 minute' FROM public.referral_partners WHERE id = 'ae900000-0000-4000-8000-0000000000b1'), 'and the time');

SELECT * FROM finish();
ROLLBACK;
