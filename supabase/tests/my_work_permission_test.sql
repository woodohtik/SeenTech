-- seen-reports-by-role-study.md, phase 4: «شغلي» is a permission of its own
-- (orders.my_work) -- on for the tailor and the owner by default, off for
-- the other built-in roles; the owner can give it to anyone (a cashier who cuts).
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/my_work_permission_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(4);

SELECT is((SELECT allowed FROM public.role_default_permissions WHERE role_key = 'tailor' AND permission_key = 'orders.my_work'), true,
  'the tailor starts with «شغلي»');
SELECT is((SELECT count(*) FROM public.role_default_permissions WHERE permission_key = 'orders.my_work' AND NOT allowed), 6::bigint,
  'the six other built-in roles have it off');
SELECT is((SELECT allowed FROM public.role_default_permissions WHERE role_key = 'owner' AND permission_key = 'orders.my_work'), true,
  'the owner has every key, this one too');
SELECT is((SELECT count(*) FROM public.role_default_permissions WHERE permission_key = 'orders.my_work'), 8::bigint,
  'every built-in role has a row for it');

SELECT * FROM finish();
ROLLBACK;
