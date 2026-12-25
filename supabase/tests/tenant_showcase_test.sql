-- seen-showcase-shop-task.md, phase 1 (20270314000000_tenant_is_showcase.sql): «محل عرض».
--  * tenants.is_showcase: false for every shop, and only on a test shop (the CHECK);
--  * the shop's owner cannot set it (the same guard as is_test: the self-edit allow-list);
--  * the super admin sets it from the shop's page, on a test shop only; support cannot;
--  * the shop's page reads it; turning «محل تجريبي» off turns «محل عرض» off with it.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/tenant_showcase_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(14);

SET session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('5c000000-0000-4000-8000-0000000000f1', 'show-super@example.invalid'),
  ('5c000000-0000-4000-8000-0000000000f2', 'show-support@example.invalid'),
  ('5c000000-0000-4000-8000-0000000000a1', 'show-owner@example.invalid');
INSERT INTO public.users (id, email) VALUES
  ('5c000000-0000-4000-8000-0000000000f1', 'show-super@example.invalid'),
  ('5c000000-0000-4000-8000-0000000000f2', 'show-support@example.invalid'),
  ('5c000000-0000-4000-8000-0000000000a1', 'show-owner@example.invalid');
INSERT INTO public.saas_users (uid, name, email, role, is_active, mfa_enabled) VALUES
  ('5c000000-0000-4000-8000-0000000000f1', 'سوبر العرض', 'show-super@example.invalid', 'super_admin', true, false),
  ('5c000000-0000-4000-8000-0000000000f2', 'دعم العرض', 'show-support@example.invalid', 'support_tech', true, false);
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical) VALUES
  ('5c100000-0000-4000-8000-000000000001', 'محل تجريبي للعرض', 'show-owner@example.invalid', '5c000000-0000-4000-8000-0000000000a1', '0500019001', 'active', true, 'mens_tailoring'),
  ('5c100000-0000-4000-8000-000000000002', 'محل حقيقي', 'show-real@example.invalid', NULL, '0500019002', 'active', false, 'mens_tailoring');
INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES
  ('5c200000-0000-4000-8000-000000000001', '5c100000-0000-4000-8000-000000000001', '5c000000-0000-4000-8000-0000000000a1', 'المالك', 'show-owner@example.invalid', 'owner', 'active');
SET session_replication_role = DEFAULT;

SELECT col_not_null('public', 'tenants', 'is_showcase', 'tenants.is_showcase is never null');
SELECT is((SELECT count(*)::int FROM public.tenants WHERE id IN ('5c100000-0000-4000-8000-000000000001', '5c100000-0000-4000-8000-000000000002') AND is_showcase), 0, 'false for every shop to begin with');
SELECT throws_ok($$UPDATE public.tenants SET is_showcase = true WHERE id = '5c100000-0000-4000-8000-000000000002'$$, '23514', NULL,
  'a shop that is not a test shop cannot be a showcase (the CHECK)');

SET LOCAL ROLE authenticated;

-- The shop's owner: not through the settings.
SELECT set_config('request.jwt.claims', '{"sub":"5c000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SELECT throws_ok($$UPDATE public.tenants SET is_showcase = true WHERE id = '5c100000-0000-4000-8000-000000000001'$$, '42501', NULL,
  'the owner cannot make their own shop a showcase');
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('5c100000-0000-4000-8000-000000000001', '{"is_showcase": true}'::jsonb)$$, '42501', NULL,
  'nor through the platform''s edit');

-- Support: not one of its fields.
SELECT set_config('request.jwt.claims', '{"sub":"5c000000-0000-4000-8000-0000000000f2","role":"authenticated","aal":"aal1"}', true);
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('5c100000-0000-4000-8000-000000000001', '{"is_showcase": true}'::jsonb)$$, '42501', NULL,
  'support cannot set it');

-- The super admin.
SELECT set_config('request.jwt.claims', '{"sub":"5c000000-0000-4000-8000-0000000000f1","role":"authenticated","aal":"aal1"}', true);
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('5c100000-0000-4000-8000-000000000002', '{"is_showcase": true}'::jsonb)$$, '22023', NULL,
  'the super admin: not on a shop that is not a test shop, and said in words');
SELECT throws_ok($$SELECT public.admin_update_tenant_profile('5c100000-0000-4000-8000-000000000001', '{"is_showcase": "yes"}'::jsonb)$$, '22023', NULL,
  'a value that is not true or false is refused');
SELECT is((public.admin_update_tenant_profile('5c100000-0000-4000-8000-000000000001', '{"is_showcase": true}'::jsonb)).is_showcase, true,
  'the super admin makes a test shop a showcase');
SELECT is(public.admin_get_tenant_page('5c100000-0000-4000-8000-000000000001') #>> '{tenant,is_showcase}', 'true', 'the shop''s page reads it');
SELECT ok(EXISTS (SELECT 1 FROM public.audit_logs WHERE target_tenant_id = '5c100000-0000-4000-8000-000000000001' AND action = 'tenant_profile_updated'
  AND metadata #> '{changes,is_showcase}' IS NOT NULL), 'and the change is in the shop''s audit line');
SELECT is((public.admin_update_tenant_profile('5c100000-0000-4000-8000-000000000001', '{"is_test": false}'::jsonb)).is_showcase, false,
  '«محل تجريبي» off turns «محل عرض» off with it');
SELECT is((public.admin_update_tenant_profile('5c100000-0000-4000-8000-000000000001', '{"is_test": true, "is_showcase": true}'::jsonb)).is_showcase, true,
  'both on in one edit');
SELECT ok('is_showcase' = ANY(public.app_platform_tenant_fields('super_admin')) AND NOT 'is_showcase' = ANY(public.app_platform_tenant_fields('support_tech')),
  'the super admin''s field only');

SELECT * FROM finish();
ROLLBACK;
