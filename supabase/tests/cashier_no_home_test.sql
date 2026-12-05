-- seen-reports-by-role-study.md, phase 3 (section 3.4): the cashier has no
-- «الرئيسية» -- they start on the point of sale and read their figures where
-- they work («ورديتي», «مكتب الطلبات»). dashboard.view is off by default for
-- the cashier; everyone else keeps it.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/cashier_no_home_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(3);

SELECT is((SELECT allowed FROM public.role_default_permissions WHERE role_key = 'cashier' AND permission_key = 'dashboard.view'), false,
  'the cashier''s default: no «الرئيسية»');
SELECT is((SELECT count(*) FROM public.role_default_permissions WHERE permission_key = 'dashboard.view' AND allowed AND role_key <> 'cashier'), 6::bigint,
  'every other role but the tailor keeps it');
SELECT is((SELECT allowed FROM public.role_default_permissions WHERE role_key = 'tailor' AND permission_key = 'dashboard.view'), false,
  'the tailor, as before, has none');

SELECT * FROM finish();
ROLLBACK;
