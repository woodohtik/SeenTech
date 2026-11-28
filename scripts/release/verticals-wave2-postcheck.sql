-- After pushing 20270125000000-000005 (verticals wave 2: furniture,
-- upholstery and curtains; quotes) to production. Read-only. Every value
-- should be true.
select
  (select name_ar from public.verticals where key = 'furniture') = 'أثاث وتنجيد وستائر'                                                   as furniture_name,
  exists (select 1 from public.vertical_field_schemas where vertical_key = 'furniture' and field_key = 'piece_type' and options ? 'ستارة' and options ? 'كنب زاوية') as piece_types,
  exists (select 1 from public.vertical_piece_defaults where vertical_key = 'furniture' and piece_type = 'كنب')                          as reference_yards,
  to_regclass('public.curtain_settings') is not null                                                                                    as curtain_settings,
  exists (select 1 from public.vertical_field_schemas where vertical_key = 'furniture' and field_key = 'warranty_months')                as warranty_field,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'image_tags') as order_image_tags,
  to_regprocedure('public.set_order_image_tags(uuid, jsonb)') is not null                                                               as set_order_image_tags,
  exists (select 1 from public.vertical_field_schemas where vertical_key = 'furniture' and field_key = 'condition_on_receipt')           as condition_on_receipt,
  (select string_agg(stage_key, ',' order by sort) from public.vertical_workflow_stages
    where vertical_key = 'furniture' and stage_key in ('ready', 'installation', 'delivered')) = 'ready,installation,delivered'           as installation_stage,
  to_regprocedure('public.record_delivery_receipt(uuid, text, text)') is not null                                                       as delivery_receipt,
  to_regclass('public.quotes') is not null and to_regclass('public.quote_lines') is not null                                            as quotes_tables,
  to_regprocedure('public.convert_quote_to_order(uuid, uuid, numeric)') is not null                                                     as convert_quote,
  not has_function_privilege('anon', 'public.quote_public_view(uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.quote_public_respond(uuid, text, text, text, text)', 'execute')              as quote_link_server_only,
  position('service_id' in pg_get_functiondef('public.create_tailoring_order(uuid, jsonb, jsonb)'::regprocedure)) > 0                  as tailoring_order_services_kept,
  position('app_take_from_rolls' in pg_get_functiondef('public.create_pos_sale(uuid, jsonb, jsonb, jsonb)'::regprocedure)) > 0         as pos_sale_rolls_kept;
