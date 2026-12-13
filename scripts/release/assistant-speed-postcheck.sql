-- seen-assistant-speed-task.md: after `db push` on production. Read only.
-- Every column should be true, and migration_recorded = 1.
select
  exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'assistant_begin_turn'
      and pg_get_function_identity_arguments(p.oid) = 'p_tenant_id text, p_provider text, p_daily_limit integer'
  ) as function_exists,
  (select prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'assistant_begin_turn' limit 1) as security_definer,
  has_function_privilege('service_role', 'public.assistant_begin_turn(text, text, integer)', 'EXECUTE') as service_role_can,
  not has_function_privilege('anon', 'public.assistant_begin_turn(text, text, integer)', 'EXECUTE') as anon_cannot,
  not has_function_privilege('authenticated', 'public.assistant_begin_turn(text, text, integer)', 'EXECUTE') as authenticated_cannot,
  (public.assistant_begin_turn('not-a-uuid', 'gemini', 0) ->> 'found') = 'false' as unknown_shop_refused,
  (select count(*) from supabase_migrations.schema_migrations where version = '20270301000000') as migration_recorded;
