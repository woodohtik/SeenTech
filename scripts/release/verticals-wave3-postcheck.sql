-- After pushing 20270126000000-000005 (verticals wave 3: specialty clothing)
-- to production. Read-only. Every value should be true.
select
  to_regclass('public.size_settings') is not null                                                                                         as size_settings,
  not exists (select 1 from public.vertical_field_schemas where vertical_key = 'specialty_clothing' and field_key in ('quantity', 'size_range')) as old_size_fields_gone,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'design_token') as design_columns,
  exists (select 1 from pg_trigger where tgname = 'trg_orders_design_gate' and tgrelid = 'public.orders'::regclass)                       as design_gate,
  to_regprocedure('public.request_design_approval(uuid, jsonb)') is not null                                                              as request_design_approval,
  to_regprocedure('public.override_design_approval(uuid, text)') is not null                                                              as override_design_approval,
  not has_function_privilege('anon', 'public.design_public_view(uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.design_public_respond(uuid, text, text, text)', 'execute')                  as design_link_server_only,
  to_regclass('public.order_deliveries') is not null                                                                                      as order_deliveries,
  to_regprocedure('public.record_partial_delivery(uuid, jsonb, text, text)') is not null                                                  as record_partial_delivery,
  to_regprocedure('public.order_delivery_remaining(uuid)') is not null                                                                    as delivery_remaining,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'customers' and column_name = 'payment_due_days') as org_customer_terms,
  to_regprocedure('public.list_overdue_orders()') is not null                                                                             as overdue_list,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'quote_lines' and column_name = 'discount_percent') as quote_discount,
  position('discount_percent' in pg_get_functiondef('public.convert_quote_to_order(uuid, uuid, numeric)'::regprocedure)) > 0           as convert_uses_discount,
  to_regclass('public.order_people') is not null                                                                                          as order_people,
  position('app_take_from_rolls' in pg_get_functiondef('public.create_pos_sale(uuid, jsonb, jsonb, jsonb)'::regprocedure)) > 0         as pos_sale_unchanged;
