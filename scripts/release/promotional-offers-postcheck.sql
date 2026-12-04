-- seen-promotional-offers-task.md: after 20270208000000 .. 20270208000004 reach a
-- database. Read only.
-- Expected: offers_table true, offers_rls true, offers_policies_tenant_scoped 4,
-- active_offers_definer true, anon_active_offers false, usage_definer true,
-- anon_usage false, order_offer_columns 2, line_offer_columns 2,
-- pos_sale_uses_offers true, tailoring_uses_offers true, update_uses_snapshot true,
-- return_by_line true, close_shift_offers true, old_orders_untouched 0,
-- migrations_recorded 5.
select
  to_regclass('public.offers') is not null as offers_table,
  (select relrowsecurity from pg_class where oid = 'public.offers'::regclass) as offers_rls,
  -- Like orders and customers: default grants, and every policy bound to the caller's shop.
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'offers'
     and coalesce(qual, '') || coalesce(with_check, '') like '%app_current_tenant_id()%') as offers_policies_tenant_scoped,
  (select prosecdef from pg_proc where oid = to_regprocedure('public.app_active_offers(timestamp with time zone, uuid)')) as active_offers_definer,
  has_function_privilege('anon', 'public.app_active_offers(timestamp with time zone, uuid)', 'execute') as anon_active_offers,
  (select prosecdef from pg_proc where oid = to_regprocedure('public.app_offer_usage()')) as usage_definer,
  has_function_privilege('anon', 'public.app_offer_usage()', 'execute') as anon_usage,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'orders'
     and column_name in ('offer_discount_amount', 'applied_offers')) as order_offer_columns,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'order_items'
     and column_name in ('offer_discount', 'offer_id')) as line_offer_columns,
  position('app_active_offers' in pg_get_functiondef(to_regproc('public.create_pos_sale'))) > 0 as pos_sale_uses_offers,
  position('app_active_offers' in pg_get_functiondef(to_regproc('public.create_tailoring_order'))) > 0 as tailoring_uses_offers,
  position('applied_offers' in pg_get_functiondef(to_regproc('public.update_tailoring_order'))) > 0 as update_uses_snapshot,
  position('v_order_has_offers' in pg_get_functiondef(to_regproc('public.process_sales_return'))) > 0 as return_by_line,
  position('offerDiscounts' in pg_get_functiondef(to_regproc('public.close_shift'))) > 0 as close_shift_offers,
  (select count(*) from public.orders where offer_discount_amount <> 0 and created_at < (
     select min(created_at) from public.offers)) as old_orders_untouched,
  (select count(*) from supabase_migrations.schema_migrations
     where version in ('20270208000000', '20270208000001', '20270208000002', '20270208000003', '20270208000004')) as migrations_recorded;
