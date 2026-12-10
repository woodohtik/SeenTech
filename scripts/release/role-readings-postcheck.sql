-- seen-role-readings-gaps-task.md: after 20270221000000 and 20270221000001 reach a
-- database (staging, production). Read only. No shop name.
-- Expected: until_signature true, old_signature_gone true, anon_cannot true,
-- staff_can true, tailor_no_customers_page true, tailor_keeps_measurements true,
-- migrations_recorded 2. shops_with_own_tailor_role and staff_overrides_on_customers_page
-- are counts for the PR (those shops and people keep what they saved).
select
  to_regprocedure('public.report_money_readings(date, date, uuid, timestamptz, timestamptz)') is not null as until_signature,
  to_regprocedure('public.report_money_readings(date, date, uuid, timestamptz)') is null as old_signature_gone,
  not has_function_privilege('anon', 'public.report_money_readings(date, date, uuid, timestamptz, timestamptz)', 'EXECUTE') as anon_cannot,
  has_function_privilege('authenticated', 'public.report_money_readings(date, date, uuid, timestamptz, timestamptz)', 'EXECUTE') as staff_can,
  (select not allowed from public.role_default_permissions where role_key = 'tailor' and permission_key = 'customers.view') as tailor_no_customers_page,
  (select allowed from public.role_default_permissions where role_key = 'tailor' and permission_key = 'customers.view_measurements') as tailor_keeps_measurements,
  (select count(distinct tenant_id) from public.roles where tenant_id is not null and role_key = 'tailor') as shops_with_own_tailor_role,
  (select count(*) from public.roles where tenant_id is null and role_key = 'tailor') as global_tailor_rows,
  (select count(*) from public.user_permission_overrides o join public.staff s on s.id = o.staff_id
    where s.role = 'tailor' and o.overrides ? 'customers.view') as staff_overrides_on_customers_page,
  (select count(distinct s.tenant_id) from public.staff s where s.role = 'tailor' and s.status = 'active') as shops_with_tailors,
  (select count(*) from supabase_migrations.schema_migrations where version in ('20270221000000', '20270221000001')) as migrations_recorded;
