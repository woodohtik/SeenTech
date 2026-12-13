-- Rollback of 20270228000000_invoice_numbering_old_numbers.sql: app_invoice_numbering
-- as it was (20270226000000), every «INV-<n>» counting again. Nothing else changed.
CREATE OR REPLACE FUNCTION public.app_invoice_numbering(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH issued AS (
    -- Every invoice number is «INV-<n>» (create_pos_sale, issue_tax_invoice_for_order).
    SELECT max(substring(invoice_number FROM '^INV-([0-9]{1,18})$')::bigint) AS n
      FROM public.tax_invoices WHERE tenant_id = p_tenant
  ), reserved AS (
    SELECT max(invoice_from + size - 1) AS n
      FROM public.offline_number_blocks WHERE tenant_id = p_tenant
  )
  SELECT jsonb_build_object(
    'last_issued', i.n,
    'reserved_to', r.n,
    'next', COALESCE((SELECT next_invoice_number FROM public.tenant_order_counters WHERE tenant_id = p_tenant), 1),
    'min_allowed', GREATEST(COALESCE(i.n, 0), COALESCE(r.n, 0)) + 1)
  FROM issued i, reserved r;
$function$;

REVOKE ALL ON FUNCTION public.app_invoice_numbering(uuid) FROM PUBLIC, anon, authenticated;
