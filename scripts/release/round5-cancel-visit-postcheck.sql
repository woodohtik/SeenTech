-- seen-live-audit-round5-2026-12-03-task.md: after 20270207000000, 20270207000001
-- and 20270207000002 reach a database. Read only.
-- Expected: cancel_takes_method true, old_cancel_gone true, cancel_security_definer true,
-- anon_can_cancel false, authenticated_can_cancel true, convert_moves_visit true,
-- cancel_cancels_appointments true, migrations_recorded 3.
select
  to_regprocedure('public.cancel_order(uuid, uuid, text, text)') is not null as cancel_takes_method,
  to_regprocedure('public.cancel_order(uuid, uuid, text)') is null as old_cancel_gone,
  (select prosecdef from pg_proc where oid = to_regprocedure('public.cancel_order(uuid, uuid, text, text)')) as cancel_security_definer,
  has_function_privilege('anon', 'public.cancel_order(uuid, uuid, text, text)', 'execute') as anon_can_cancel,
  has_function_privilege('authenticated', 'public.cancel_order(uuid, uuid, text, text)', 'execute') as authenticated_can_cancel,
  position('UPDATE public.appointments' in pg_get_functiondef(
    'public.convert_quote_to_order(uuid, uuid, numeric, timestamp with time zone, text)'::regprocedure)) > 0 as convert_moves_visit,
  position('UPDATE public.appointments' in pg_get_functiondef('public.cancel_order(uuid, uuid, text, text)'::regprocedure)) > 0 as cancel_cancels_appointments,
  (select count(*) from supabase_migrations.schema_migrations where version in ('20270207000000', '20270207000001', '20270207000002')) as migrations_recorded;
