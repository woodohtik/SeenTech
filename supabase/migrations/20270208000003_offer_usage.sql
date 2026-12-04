-- seen-promotional-offers-task.md, phase 6: for each of the shop's offers, how
-- many orders it was applied to and what it took off (from the orders'
-- snapshots, applied_offers; cancelled orders not counted). The settings
-- screen shows it beside each offer. Totals only, the caller's own shop.
--
-- Test: supabase/tests/offers_sales_test.sql
-- Rollback: supabase/rollbacks/20270208_offer_usage.down.sql

CREATE OR REPLACE FUNCTION public.app_offer_usage()
RETURNS TABLE(offer_id uuid, uses bigint, total numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT (a->>'id')::uuid, count(*), COALESCE(sum((a->>'amount')::numeric), 0)
    FROM public.orders o
    CROSS JOIN LATERAL jsonb_array_elements(o.applied_offers) AS a
   WHERE o.tenant_id = app_current_tenant_id()
     AND jsonb_typeof(o.applied_offers) = 'array'
     AND o.status IS DISTINCT FROM 'cancelled'
     AND (a->>'id') ~ '^[0-9a-f-]{36}$'
   GROUP BY 1;
$$;
REVOKE ALL ON FUNCTION public.app_offer_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_offer_usage() TO authenticated;
