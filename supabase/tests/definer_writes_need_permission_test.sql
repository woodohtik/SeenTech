-- seen-permissions-audit-2026-12-10-task.md, phase 4: a SECURITY DEFINER
-- function the browser may call (EXECUTE for authenticated) that writes
-- (insert, update ... set, delete) checks who is calling: a permission
-- (app_has_permission), the platform admin (app_is_super_admin, or
-- app_is_platform_billing for the billing admin too, app_platform_role for the
-- four platform roles, 20270302000000), the shop's
-- owner or manager (owner_uid, 'owner', app_is_shop_manager) -- or it is named
-- below with its reason. A new function that writes for anyone stops CI.
-- Trigger functions are out: nobody calls them.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/definer_writes_need_permission_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(2);

CREATE FUNCTION pg_temp.unguarded_definer_writes() RETURNS SETOF text LANGUAGE sql AS $$
  SELECT p.proname::text
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.prosecdef AND p.prokind = 'f'
     AND p.prorettype <> 'trigger'::regtype
     AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
     AND p.prosrc ~* '(insert\s+into|update\s+(public\.)?[a-z_]+\s+set|delete\s+from)'
     AND p.prosrc !~* '(app_has_permission|app_is_super_admin|app_is_platform_billing|app_platform_role|app_is_shop_manager|owner_uid|''owner'')'
$$;

CREATE TEMP TABLE allowed (name text PRIMARY KEY, why text NOT NULL);
INSERT INTO allowed VALUES
  ('mark_setup', 'the caller''s own shop only (p_tenant = app_current_tenant_id(), 20270220000001); Onboarding.tsx calls it'),
  ('accept_legal_terms', 'the caller''s own consent, by auth.uid()'),
  ('accept_partner_legal_terms', 'the referral partner''s own consent, by auth.uid()'),
  ('register_referral_partner', 'creates the caller''s own partner account, once, by auth.uid()'),
  ('ensure_partner_referral_code', 'the caller''s own active partner account, by auth.uid()'),
  ('request_partner_withdrawal', 'the caller''s own partner wallet, by auth.uid()'),
  ('claim_milestone', 'the caller''s own shop only (app_current_tenant_id(); NULL for a super admin), once per key, and only what app_milestone_reached finds on the shop''s own data (20270309000000, seen-first-time-celebrations-task.md)');

-- 1. The check sees a function that writes for anyone (planted here, rolled back).
CREATE FUNCTION public.zz_writes_for_anyone(p_tenant uuid) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  DELETE FROM public.notifications WHERE tenant_id = p_tenant;
END $f$;
GRANT EXECUTE ON FUNCTION public.zz_writes_for_anyone(uuid) TO authenticated;
SELECT ok('zz_writes_for_anyone' IN (SELECT pg_temp.unguarded_definer_writes()),
          'a new definer function that writes with no check is caught');
DROP FUNCTION public.zz_writes_for_anyone(uuid);

-- 2. None outside the named list.
SELECT is(
  (SELECT coalesce(array_agg(f ORDER BY f), '{}') FROM pg_temp.unguarded_definer_writes() f WHERE f NOT IN (SELECT name FROM allowed)),
  '{}'::text[],
  'every definer function that writes checks the caller, or is named with its reason');

SELECT * FROM finish();
ROLLBACK;
