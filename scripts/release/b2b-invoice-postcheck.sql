-- seen-b2b-tax-invoice-official-task.md: after 20270225000000 reaches a database (staging,
-- production). Read only. No shop name, no customer.
-- Expected: new_columns 5, iban_check true, helpers 4, sale_checks_b2b true,
-- issue_checks_b2b true, owner_may_write_address true, migration_recorded 1,
-- business_customers_without_address: a number (they are asked once, at their next business sale).
select
  (select count(*) from information_schema.columns
    where table_schema = 'public'
      and ((table_name = 'customers' and column_name in ('cr_number', 'national_address'))
        or (table_name = 'tenants' and column_name in ('national_address', 'iban', 'bank_name')))) as new_columns,
  exists (select 1 from pg_constraint where conname = 'tenants_iban_saudi') as iban_check,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('app_is_valid_saudi_vat', 'app_national_address_complete',
                        'app_invoice_notes_meta', 'app_check_b2b_invoice')) as helpers,
  position('app_check_b2b_invoice' in pg_get_functiondef('public.create_pos_sale'::regproc)) > 0 as sale_checks_b2b,
  position('app_check_b2b_invoice' in pg_get_functiondef('public.issue_tax_invoice_for_order'::regproc)) > 0 as issue_checks_b2b,
  position('national_address' in pg_get_functiondef('public.tenants_no_self_billing_escalation'::regproc)) > 0
    as owner_may_write_address,
  (select count(*) from supabase_migrations.schema_migrations where version = '20270225000000') as migration_recorded,
  (select count(*) from public.customers
    where nullif(btrim(coalesce(vat_number, '')), '') is not null
      and not public.app_national_address_complete(national_address)) as business_customers_without_address;
