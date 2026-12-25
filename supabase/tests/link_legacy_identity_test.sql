-- seen-legacy-account-relink-task.md, phase 1: link_legacy_identity() links the old sign-in system's rows
-- (a 28-character uid that is not in auth.users) to the account signed in now, by its confirmed email.
--   * a cashier's and an owner's old rows (staff, tenants, tailor_requests, users) are linked;
--   * a row on a live account is never touched; an unconfirmed email links nothing;
--   * an old users row with the email is kept as «<email>.old-<8>», and a new one is made;
--   * the email of another live account: email_conflict, nothing changed;
--   * an old saas_users row is never linked: one legacy_admin_unlinked line in 24 hours;
--   * a person who already has a row in a shop on the new account gets no second one there;
--   * visitors cannot call it; a second call changes nothing more.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/link_legacy_identity_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(33);

SET session_replication_role = replica;
-- Accounts signed in now (auth.users). B has not confirmed its email; L and D are other live people.
INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
  ('e1100000-0000-4000-8000-0000000000a1', 'lli-cashier@example.invalid', now(), '{"full_name":"كاشير قديم"}'),
  ('e1100000-0000-4000-8000-0000000000b1', 'lli-unconfirmed@example.invalid', NULL, '{}'),
  ('e1100000-0000-4000-8000-0000000000c1', 'lli-conflict@example.invalid', now(), '{}'),
  ('e1100000-0000-4000-8000-0000000000d1', 'lli-live-other@example.invalid', now(), '{}'),
  ('e1100000-0000-4000-8000-0000000000e1', 'lli-admin@example.invalid', now(), '{}'),
  ('e1100000-0000-4000-8000-0000000000f1', 'lli-dup@example.invalid', now(), '{}'),
  ('e1100000-0000-4000-8000-0000000000a7', 'lli-owner@example.invalid', now(), '{"full_name":"صاحب محل قديم"}'),
  ('e1100000-0000-4000-8000-0000000000aa', 'lli-live@example.invalid', now(), '{}');
-- users rows: the old ones (28-character ids, not in auth.users), and the live people's.
INSERT INTO public.users (id, email, display_name, phone) VALUES
  ('LLIoldCashier0000000000000a1', 'lli-cashier@example.invalid', 'قديم', ''),
  ('LLIoldOwner00000000000000a7x', 'lli-owner@example.invalid', 'قديم', ''),
  ('LLIoldAdmin00000000000000e1x', 'lli-admin@example.invalid', 'قديم', ''),
  ('LLIoldUnconfirmed0000000b1xx', 'lli-unconfirmed@example.invalid', 'قديم', ''),
  ('LLIoldDup000000000000000f1xx', 'lli-dup-old@example.invalid', 'قديم', ''),
  ('e1100000-0000-4000-8000-0000000000d1', 'lli-conflict@example.invalid', 'حي ثاني', ''),
  ('e1100000-0000-4000-8000-0000000000f1', 'lli-dup@example.invalid', 'مكرر', ''),
  ('e1100000-0000-4000-8000-0000000000aa', 'lli-live@example.invalid', 'حي', '');
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, plan_id, inventory_strategy) VALUES
  ('e1200000-0000-4000-8000-000000000001', 'محل الكاشير', 'lli-live@example.invalid', 'e1100000-0000-4000-8000-0000000000aa', '', 'active', true, 'mens_tailoring', 'free', 'centralized'),
  ('e1200000-0000-4000-8000-000000000002', 'محل صاحبه قديم', 'lli-owner@example.invalid', 'LLIoldOwner00000000000000a7x', '', 'active', true, 'mens_tailoring', 'free', 'centralized'),
  ('e1200000-0000-4000-8000-000000000003', 'محل ثالث', 'lli-live@example.invalid', 'e1100000-0000-4000-8000-0000000000aa', '', 'active', true, 'mens_tailoring', 'free', 'centralized');
INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES
  ('e1300000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000001', 'Main', '', true),
  ('e1300000-0000-4000-8000-000000000002', 'e1200000-0000-4000-8000-000000000002', 'Main', '', true),
  ('e1300000-0000-4000-8000-000000000003', 'e1200000-0000-4000-8000-000000000003', 'Main', '', true);
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES
  -- shop 1: its live owner, the old cashier, an unconfirmed person's old row, and «lli-dup» twice (live and old)
  ('e1400000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000001', 'e1100000-0000-4000-8000-0000000000aa', 'مالك', 'lli-live@example.invalid', 'owner', 'active', 'e1300000-0000-4000-8000-000000000001'),
  ('e1400000-0000-4000-8000-000000000002', 'e1200000-0000-4000-8000-000000000001', 'LLIoldCashier0000000000000a1', 'كاشير قديم', 'lli-cashier@example.invalid', 'cashier', 'active', 'e1300000-0000-4000-8000-000000000001'),
  ('e1400000-0000-4000-8000-000000000003', 'e1200000-0000-4000-8000-000000000001', 'LLIoldUnconfirmed0000000b1xx', 'غير مأكد', 'lli-unconfirmed@example.invalid', 'cashier', 'active', 'e1300000-0000-4000-8000-000000000001'),
  ('e1400000-0000-4000-8000-000000000004', 'e1200000-0000-4000-8000-000000000001', 'e1100000-0000-4000-8000-0000000000f1', 'مكرر حي', 'lli-dup-live@example.invalid', 'cashier', 'active', 'e1300000-0000-4000-8000-000000000001'),
  ('e1400000-0000-4000-8000-000000000005', 'e1200000-0000-4000-8000-000000000001', 'LLIoldDup000000000000000f1xx', 'مكرر قديم', 'lli-dup@example.invalid', 'cashier', 'active', 'e1300000-0000-4000-8000-000000000001'),
  -- shop 2: the old owner's own row
  ('e1400000-0000-4000-8000-000000000006', 'e1200000-0000-4000-8000-000000000002', 'LLIoldOwner00000000000000a7x', 'صاحب محل قديم', 'lli-owner@example.invalid', 'owner', 'active', 'e1300000-0000-4000-8000-000000000002'),
  -- shop 3: a row with the cashier's email on a live account -- never touched
  ('e1400000-0000-4000-8000-000000000007', 'e1200000-0000-4000-8000-000000000003', 'e1100000-0000-4000-8000-0000000000aa', 'حي بنفس الإيميل', 'lli-cashier@example.invalid', 'cashier', 'active', 'e1300000-0000-4000-8000-000000000003');
INSERT INTO public.tailor_requests (name, phone, email, uid, tenant_id, status, onboarding_step) VALUES
  ('صاحب محل قديم', '', 'lli-owner@example.invalid', 'LLIoldOwner00000000000000a7x', 'e1200000-0000-4000-8000-000000000002', 'approved', 4);
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('LLIoldAdmin00000000000000e1x', 'أدمن قديم', 'lli-admin@example.invalid', 'super_admin', true, false);
SET session_replication_role = DEFAULT;

SELECT has_function('public', 'link_legacy_identity', ARRAY[]::text[], 'link_legacy_identity() exists');
SELECT ok(NOT has_function_privilege('anon', 'public.link_legacy_identity()', 'execute'), 'not for visitors');
SELECT ok(has_function_privilege('authenticated', 'public.link_legacy_identity()', 'execute'), 'for a signed-in account');
SELECT is((SELECT prosecdef FROM pg_proc WHERE oid = 'public.link_legacy_identity()'::regprocedure), true, 'SECURITY DEFINER');
SELECT ok((SELECT proconfig::text FROM pg_proc WHERE oid = 'public.link_legacy_identity()'::regprocedure) LIKE '%search_path=public%', 'a fixed search_path');

SET LOCAL ROLE authenticated;

-- The old cashier signs in.
SELECT set_config('request.jwt.claims', '{"sub":"e1100000-0000-4000-8000-0000000000a1","role":"authenticated","email":"lli-cashier@example.invalid"}', true);
SELECT is(public.link_legacy_identity() ->> 'status', 'ok', 'cashier: ok');
RESET ROLE;
SELECT is((SELECT uid FROM public.staff WHERE id = 'e1400000-0000-4000-8000-000000000002'), 'e1100000-0000-4000-8000-0000000000a1', 'cashier: the old row is on the new account');
SELECT is((SELECT uid FROM public.staff WHERE id = 'e1400000-0000-4000-8000-000000000007'), 'e1100000-0000-4000-8000-0000000000aa', 'a row with the same email on a live account is not touched');
SELECT is((SELECT email::text FROM public.users WHERE id = 'LLIoldCashier0000000000000a1'), 'lli-cashier@example.invalid.old-LLIoldCa', 'the old users row is kept, its email freed');
SELECT is((SELECT email::text FROM public.users WHERE id = 'e1100000-0000-4000-8000-0000000000a1'), 'lli-cashier@example.invalid', 'a users row for the new account');
SELECT is((SELECT display_name FROM public.users WHERE id = 'e1100000-0000-4000-8000-0000000000a1'), 'كاشير قديم', 'its name from the account');
SELECT is((SELECT uid FROM public.staff WHERE id = 'e1400000-0000-4000-8000-000000000001'), 'e1100000-0000-4000-8000-0000000000aa', 'the shop''s live owner row is not touched');

-- Called again: nothing more.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"e1100000-0000-4000-8000-0000000000a1","role":"authenticated","email":"lli-cashier@example.invalid"}', true);
SELECT is(public.link_legacy_identity(), '{"status":"ok","users_row":"existed","staff":0,"tenants":0,"requests":0,"legacy_admin":false}'::jsonb, 'cashier again: nothing more to link');

-- An unconfirmed email: nothing.
SELECT set_config('request.jwt.claims', '{"sub":"e1100000-0000-4000-8000-0000000000b1","role":"authenticated","email":"lli-unconfirmed@example.invalid"}', true);
SELECT is(public.link_legacy_identity() ->> 'status', 'skipped', 'unconfirmed email: skipped');
RESET ROLE;
SELECT is((SELECT uid FROM public.staff WHERE id = 'e1400000-0000-4000-8000-000000000003'), 'LLIoldUnconfirmed0000000b1xx', 'unconfirmed: the old row stays');
SELECT is((SELECT count(*)::int FROM public.users WHERE id = 'e1100000-0000-4000-8000-0000000000b1'), 0, 'unconfirmed: no users row');

-- The email belongs to another live account in users: email_conflict, nothing changed.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"e1100000-0000-4000-8000-0000000000c1","role":"authenticated","email":"lli-conflict@example.invalid"}', true);
SELECT is(public.link_legacy_identity() ->> 'status', 'email_conflict', 'another live account''s email: email_conflict');
RESET ROLE;
SELECT is((SELECT email::text FROM public.users WHERE id = 'e1100000-0000-4000-8000-0000000000d1'), 'lli-conflict@example.invalid', 'email_conflict: the live account''s row is not touched');
SELECT is((SELECT count(*)::int FROM public.users WHERE id = 'e1100000-0000-4000-8000-0000000000c1'), 0, 'email_conflict: no users row made');

-- An old platform admin: never linked, one line in the security log.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"e1100000-0000-4000-8000-0000000000e1","role":"authenticated","email":"lli-admin@example.invalid"}', true);
SELECT is(public.link_legacy_identity() ->> 'legacy_admin', 'true', 'old admin: legacy_admin');
SELECT is(public.link_legacy_identity() ->> 'legacy_admin', 'true', 'old admin, again: still legacy_admin');
RESET ROLE;
SELECT is((SELECT uid FROM public.saas_users WHERE email = 'lli-admin@example.invalid'), 'LLIoldAdmin00000000000000e1x', 'old admin: saas_users is not changed');
SELECT is((SELECT count(*)::int FROM public.saas_users WHERE uid = 'e1100000-0000-4000-8000-0000000000e1'), 0, 'old admin: no admin row on the new account');
SELECT is((SELECT count(*)::int FROM public.saas_security_logs WHERE user_id = 'e1100000-0000-4000-8000-0000000000e1' AND action = 'legacy_admin_unlinked'), 1, 'old admin: one security line, not two');
SELECT is((SELECT details FROM public.saas_security_logs WHERE user_id = 'e1100000-0000-4000-8000-0000000000e1' AND action = 'legacy_admin_unlinked'), 'LLIoldAdmin00000000000000e1x', 'the line names the old id');

-- A person with a row in shop 1 on the new account: the old row there is not linked (no second row).
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"e1100000-0000-4000-8000-0000000000f1","role":"authenticated","email":"lli-dup@example.invalid"}', true);
SELECT is((public.link_legacy_identity() ->> 'staff')::int, 0, 'already in the shop: nothing linked there');
RESET ROLE;
SELECT is((SELECT uid FROM public.staff WHERE id = 'e1400000-0000-4000-8000-000000000005'), 'LLIoldDup000000000000000f1xx', 'already in the shop: the old row stays');

-- The old owner: the shop, the owner row and the sign-up request.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"e1100000-0000-4000-8000-0000000000a7","role":"authenticated","email":"lli-owner@example.invalid"}', true);
SELECT is(public.link_legacy_identity(), '{"status":"ok","users_row":"created","staff":1,"tenants":1,"requests":1,"legacy_admin":false}'::jsonb, 'owner: shop, owner row and request linked');
RESET ROLE;
SELECT is((SELECT owner_uid FROM public.tenants WHERE id = 'e1200000-0000-4000-8000-000000000002'), 'e1100000-0000-4000-8000-0000000000a7', 'owner: the shop is on the new account');
SELECT is((SELECT uid FROM public.staff WHERE id = 'e1400000-0000-4000-8000-000000000006'), 'e1100000-0000-4000-8000-0000000000a7', 'owner: the owner row is on the new account');
SELECT is((SELECT uid FROM public.tailor_requests WHERE email = 'lli-owner@example.invalid'), 'e1100000-0000-4000-8000-0000000000a7', 'owner: the request is on the new account');
SELECT is((SELECT owner_uid FROM public.tenants WHERE id = 'e1200000-0000-4000-8000-000000000003'), 'e1100000-0000-4000-8000-0000000000aa', 'a shop on a live account is not touched');

-- The request is the caller's again after the call (the server's role only inside it).
SELECT is(current_setting('request.jwt.claims', true)::jsonb ->> 'role', 'authenticated', 'the request''s role is put back after the call');

SELECT * FROM finish();
ROLLBACK;
