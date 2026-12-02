-- seen-full-live-audit-2026-12-02-task.md, H1: the shops whose setup is not
-- marked finished (tailor_requests.onboarding_step < 4) -- stuck on the
-- legacy_id fault, or simply not gone on? Read-only; no names, no emails,
-- no phones: one row per shop, its signs of how far it got.
select
  t.created_at::date                                                   as signed_up,
  tr.onboarding_step                                                   as step,
  t.is_tax_enabled                                                     as vat_on,
  coalesce(t.vat_number, '') <> ''                                     as has_vat_number,
  coalesce(t.address, '') <> ''                                        as has_address,
  t.legacy_id like '{%'                                                as legacy_id_is_a_document,
  (select count(*) from public.branches b where b.tenant_id = t.id)    as branches,
  (select count(*) from public.staff s where s.tenant_id = t.id)       as staff,
  (select count(*) from public.orders o where o.tenant_id = t.id)      as orders,
  (select count(*) from public.customers c where c.tenant_id = t.id)   as customers,
  t.updated_at::date                                                   as last_change
from public.tailor_requests tr
join public.tenants t on t.id = tr.tenant_id
where coalesce(tr.onboarding_step, 0) < 4
order by t.created_at desc;
