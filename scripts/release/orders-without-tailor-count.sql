-- How many new tailoring orders may have lost their tailor.
-- From 2026-11-19 (the one order form, 4021a9fc) until the fix (d829533f, in
-- production 2026-12-02) the tailor chosen on a NEW order was dropped before
-- the save: the order was stored with assigned_tailor_id null. A tailor set
-- later from the order's edit window was saved.
--
-- Read-only; numbers only, no names. The lost choice left no trace, so
-- `without_tailor` is an UPPER bound: it also counts orders nobody chose a
-- tailor for. Only shops that have a tailor are counted (the others had
-- nothing to choose). The `before_*` columns are the same count for the 30
-- days before, to compare the share.
with shops as (
  select distinct tenant_id from public.staff where role = 'tailor'
), o as (
  select o.tenant_id, o.status, o.assigned_tailor_id, o.calculated_commission,
         o.created_at >= timestamptz '2026-11-19 00:00+03' as in_window
  from public.orders o
  join shops s on s.tenant_id = o.tenant_id
  where o.kind = 'tailoring'
    and o.status <> 'cancelled'
    and o.created_at >= timestamptz '2026-10-20 00:00+03'
    and o.created_at <  timestamptz '2026-12-02 00:30+03'
)
select
  count(*) filter (where in_window)                                                        as orders_in_window,
  count(*) filter (where in_window and assigned_tailor_id is null)                         as without_tailor,
  count(*) filter (where in_window and assigned_tailor_id is not null)                     as with_tailor_set_later,
  count(*) filter (where in_window and assigned_tailor_id is null and status = 'delivered') as without_tailor_delivered,
  count(distinct tenant_id) filter (where in_window and assigned_tailor_id is null)        as shops_with_such_orders,
  count(*) filter (where not in_window)                                                    as before_orders,
  count(*) filter (where not in_window and assigned_tailor_id is null)                     as before_without_tailor
from o;
