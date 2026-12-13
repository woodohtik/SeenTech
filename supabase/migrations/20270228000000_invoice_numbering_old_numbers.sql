-- seen-quickstart-settings-invoice-numbers-task.md, phase 4 (the staging trial, 13 Dec).
--
-- «noman Store» showed «آخر فاتورة صدرت: INV-1794168970520320» and «أقل رقم
-- مسموح: 1794168970520321» while its next invoice was INV-169: the old offline
-- fallback once named invoices after a timestamp (INV-1794168970520320,
-- INV-8403100313). The lowest start took the largest of them, past the
-- 999999999 that set_invoice_number_start allows, so such a shop could never
-- set a start at all.
--
-- Only an issued number the counter can reach counts now: 1 to 999999999, the
-- same range as a start. A number past it can never be met again -- the
-- counter only counts up from a start inside that range, one by one.
--
-- From the snapshot supabase/schema/functions/app_invoice_numbering.sql; the
-- only change is the range on «issued». set_invoice_number_start and
-- get_invoice_numbering read this function and are not touched.

CREATE OR REPLACE FUNCTION public.app_invoice_numbering(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH issued AS (
    -- Every invoice number is «INV-<n>» (create_pos_sale, issue_tax_invoice_for_order).
    -- Only the counter's range counts (1 to 999999999, as a start): an old
    -- timestamp number past it (INV-1794168970520320) is never met again.
    SELECT max(x.n) AS n
      FROM (SELECT substring(invoice_number FROM '^INV-([0-9]{1,18})$')::bigint AS n
              FROM public.tax_invoices WHERE tenant_id = p_tenant) x
     WHERE x.n <= 999999999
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

-- Internal: only the two settings functions read it (as before).
REVOKE ALL ON FUNCTION public.app_invoice_numbering(uuid) FROM PUBLIC, anon, authenticated;
