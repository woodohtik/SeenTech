-- seen-measurements-default-view-fields-style-on-order-task.md, phase 0:
-- how many shops notice the advanced measurements being hidden.
-- Read-only; numbers only, no names.
with adv(k) as (values ('sleeveCuff'), ('sleeveTopWidth'), ('sleeveHem'), ('cuffWidth'), ('waist'), ('bottomHem'), ('neckFold'))
select
  (select count(distinct tenant_id) from public.tenant_measurement_fields)                                   as shops_with_own_fields,
  (select count(*) from public.tenant_measurement_fields f join adv on adv.k = f.field_key
     where f.set_key = 'thobe' and f.kind = 'builtin' and not f.hidden)                                      as builtin_advanced_rows_shown,
  (select count(distinct f.tenant_id) from public.tenant_measurement_fields f join adv on adv.k = f.field_key
     where f.set_key = 'thobe' and f.kind = 'builtin' and not f.hidden)                                      as shops_with_builtin_advanced_shown,
  (select count(*) from public.tenant_measurement_fields where kind <> 'builtin' and tier = 'advanced')      as library_or_own_advanced_rows,
  (select count(distinct c.tenant_id) from public.customers c
     where exists (select 1 from adv where coalesce((c.measurements ->> adv.k)::numeric, 0) > 0))            as shops_with_customer_advanced_values,
  (select count(*) from public.customers c
     where exists (select 1 from adv where coalesce((c.measurements ->> adv.k)::numeric, 0) > 0))            as customers_with_advanced_values;
