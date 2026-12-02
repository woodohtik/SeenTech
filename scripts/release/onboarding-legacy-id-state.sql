-- seen-full-live-audit-2026-12-02-task.md, finding H1 (ح1): a shop that
-- registers as VAT-registered cannot finish its setup once another shop took
-- the same path -- tenants_tax_settings_sync writes the settings document
-- into tenants.legacy_id, which is unique.
--
-- The state of a database BEFORE the fix. Read-only; numbers and booleans
-- only, no names. Run it on production to know whether the fault is live and
-- whether shops are stuck.
select
  -- the function writes the document into legacy_id (the fault)
  position('NEW.legacy_id := CASE' in pg_get_functiondef('public.tenants_tax_settings_sync()'::regprocedure)) > 0 as function_writes_legacy_id,
  -- ... and also when only the two columns change (the onboarding path)
  position('default_tax_rate IS DISTINCT FROM' in pg_get_functiondef('public.tenants_tax_settings_sync()'::regprocedure)) > 0 as columns_path_present,
  exists (select 1 from pg_constraint where conname = 'tenants_legacy_id_key')                         as unique_constraint,
  (select count(*) from public.tenants)                                                                as shops,
  (select count(*) from public.tenants where legacy_id like '{%')                                      as legacy_id_is_a_document,
  -- the slot every default VAT sign-up collides on
  (select count(*) from public.tenants where legacy_id = '{"enabled": true, "vatRate": 15}')           as default_slot_taken,
  -- a document in legacy_id that tax_settings doesn't have: must be copied before any cleanup
  (select count(*) from public.tenants where legacy_id like '{%' and tax_settings is null)             as document_only_in_legacy_id,
  (select count(*) from public.tenants where legacy_id is not null and legacy_id not like '{%')        as real_legacy_ids,
  -- shops that did not finish the setup
  (select count(*) from public.tenants where status is distinct from 'active')                         as shops_not_active,
  (select count(*) from public.tenants where status is distinct from 'active'
      and created_at >= now() - interval '60 days')                                                    as shops_not_active_last_60_days,
  (select count(*) from public.tailor_requests where coalesce(onboarding_step, 0) < 4
      and tenant_id is not null)                                                                       as setup_not_finished,
  (select count(*) from public.tailor_requests where coalesce(onboarding_step, 0) < 4
      and tenant_id is not null and created_at >= now() - interval '60 days')                          as setup_not_finished_last_60_days,
  (select max(created_at)::date from public.tenants where status = 'active')                           as last_shop_that_finished;
