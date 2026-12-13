-- seen-simplified-invoice-no-trn-task.md: read-only, before and after
-- supabase/migrations/20270223000000_tax_without_trn.sql.
-- Before: what the migration will turn on. After: that it did, and that it kept
-- its backup (rollback: supabase/rollbacks/20270223_tax_without_trn.down.sql).
SELECT
  (SELECT count(*) FROM public.tenants WHERE NOT COALESCE(is_tax_enabled, false)) AS shops_tax_off,
  (SELECT count(*) FROM public.tenants WHERE NOT COALESCE(is_tax_enabled, false) AND is_test) AS of_them_test_shops,
  (SELECT count(*) FROM public.inventory_items i JOIN public.tenants t ON t.id = i.tenant_id
     WHERE NOT COALESCE(t.is_tax_enabled, false) AND COALESCE(i.tax_type, 'exclusive') = 'exclusive') AS items_to_inclusive,
  (SELECT count(*) FROM public.tenants WHERE COALESCE(btrim(vat_number), '') = '') AS shops_without_vat_number,
  to_regclass('public.tax_without_trn_backup') IS NOT NULL AS backup_table_exists,
  (SELECT column_default FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'is_tax_enabled') AS is_tax_enabled_default,
  (SELECT count(*) FROM public.tax_invoices WHERE zatca_status = 'no_trn') AS invoices_no_trn,
  (SELECT count(*) FROM public.tax_invoices WHERE zatca_status = 'no_trn' AND icv IS NOT NULL) AS no_trn_with_icv_must_be_0,
  position('no_trn' IN pg_get_functiondef('public.zatca_stamp_document()'::regprocedure)) > 0 AS stamp_knows_no_trn;

-- After only (the table exists once the migration ran): what was turned on.
-- SELECT kind, count(*) FROM public.tax_without_trn_backup GROUP BY kind;
