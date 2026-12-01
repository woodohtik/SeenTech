-- Why orders-without-tailor-count.sql returned zeros: which of its three
-- conditions is empty. Read-only; numbers only, no names.
select
  (select count(*) from public.orders where kind = 'tailoring')                                             as tailoring_orders_ever,
  (select count(*) from public.orders where kind = 'tailoring' and status <> 'cancelled'
      and created_at >= timestamptz '2026-11-19 00:00+03')                                                  as tailoring_orders_since_nov19,
  (select count(*) from public.orders where kind = 'tailoring' and assigned_tailor_id is not null)          as tailoring_orders_with_tailor_ever,
  (select max(created_at)::date from public.orders where kind = 'tailoring')                                as last_tailoring_order_day,
  (select count(*) from public.staff where role = 'tailor')                                                 as tailor_staff,
  (select count(distinct tenant_id) from public.staff where role = 'tailor')                                as shops_with_a_tailor,
  (select count(distinct o.tenant_id) from public.orders o where o.kind = 'tailoring'
      and o.created_at >= timestamptz '2026-11-19 00:00+03')                                                as shops_with_orders_since_nov19;
