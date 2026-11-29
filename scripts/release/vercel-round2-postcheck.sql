-- After pushing 20270127000000-000002 (the starter kit per vertical, and
-- seen-vercel-usage-round2: the print relay's clean-up in pg_cron and the
-- print agent asking Supabase directly) to production. Read-only.
-- Every value should be true; anon_definer_functions should be 7 (it was 5:
-- the two print agent functions, each checking the station's token).
select
  to_regclass('public.vertical_starter_items') is not null
    and to_regclass('public.vertical_starter_components') is not null                                                                   as starter_tables,
  (select count(distinct vertical_key) from public.vertical_starter_items) >= 4                                                          as starter_rows_per_vertical,
  has_function_privilege('authenticated', 'public.apply_vertical_starter()', 'execute')
    and not has_function_privilege('anon', 'public.apply_vertical_starter()', 'execute')                                                as starter_for_shops_only,
  to_regprocedure('public.print_relay_sweep()') is not null
    and not has_function_privilege('anon', 'public.print_relay_sweep()', 'execute')
    and not has_function_privilege('authenticated', 'public.print_relay_sweep()', 'execute')                                            as relay_sweep_private,
  case when exists (select 1 from pg_extension where extname = 'pg_cron')
       then (xpath('/row/n/text()', query_to_xml('select count(*) as n from cron.job where jobname = ''seen_print_relay_sweep''', false, true, '')))[1]::text = '1'
       else false end                                                                                                                    as relay_sweep_scheduled,
  not has_function_privilege('anon', 'public.app_print_station_ok(text, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.app_print_station_ok(text, text)', 'execute')                              as token_check_private,
  has_function_privilege('anon', 'public.print_agent_claim_job(text, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.print_agent_claim_job(text, text)', 'execute')                             as claim_for_agent_only,
  has_function_privilege('anon', 'public.print_agent_report_result(text, text, text, boolean, text, integer)', 'execute')
    and not has_function_privilege('authenticated', 'public.print_agent_report_result(text, text, text, boolean, text, integer)', 'execute') as report_for_agent_only,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE'))                                     as anon_definer_functions;
