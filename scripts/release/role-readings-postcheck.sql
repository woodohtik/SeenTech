-- seen-role-readings-gaps-task.md: after 20270221000000 reaches a database
-- (staging, production). Read only. No shop name.
-- Expected: until_signature true, old_signature_gone true, anon_cannot true,
-- staff_can true, migrations_recorded 1.
select
  to_regprocedure('public.report_money_readings(date, date, uuid, timestamptz, timestamptz)') is not null as until_signature,
  to_regprocedure('public.report_money_readings(date, date, uuid, timestamptz)') is null as old_signature_gone,
  not has_function_privilege('anon', 'public.report_money_readings(date, date, uuid, timestamptz, timestamptz)', 'EXECUTE') as anon_cannot,
  has_function_privilege('authenticated', 'public.report_money_readings(date, date, uuid, timestamptz, timestamptz)', 'EXECUTE') as staff_can,
  (select count(*) from supabase_migrations.schema_migrations where version in ('20270221000000')) as migrations_recorded;
