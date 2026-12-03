-- seen-live-audit-round4-2026-12-03-task.md: after 20270206000000 and
-- 20270206000001 reach a database. Read only.
-- Expected: close_shift_reports_collections true, convert_takes_date_and_method true,
-- old_convert_gone true, convert_security_definer true, anon_can_convert false,
-- authenticated_can_convert true, migrations_recorded 2.
select
  position('orderCollections' in pg_get_functiondef('public.close_shift(uuid, uuid, numeric, text)'::regprocedure)) > 0
    as close_shift_reports_collections,
  to_regprocedure('public.convert_quote_to_order(uuid, uuid, numeric, timestamp with time zone, text)') is not null
    as convert_takes_date_and_method,
  to_regprocedure('public.convert_quote_to_order(uuid, uuid, numeric)') is null
    as old_convert_gone,
  (select prosecdef from pg_proc where oid = to_regprocedure('public.convert_quote_to_order(uuid, uuid, numeric, timestamp with time zone, text)'))
    as convert_security_definer,
  has_function_privilege('anon', 'public.convert_quote_to_order(uuid, uuid, numeric, timestamp with time zone, text)', 'execute')
    as anon_can_convert,
  has_function_privilege('authenticated', 'public.convert_quote_to_order(uuid, uuid, numeric, timestamp with time zone, text)', 'execute')
    as authenticated_can_convert,
  (select count(*) from supabase_migrations.schema_migrations where version in ('20270206000000', '20270206000001'))
    as migrations_recorded;
