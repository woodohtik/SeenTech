-- seen-order-speed-number-fields-task.md, phase 1: «طلب جديد»'s customers in one read.
--
-- The page (src/components/orders/customerPickList.ts) made two to four reads one after the
-- other before the first name showed: the shop's latest 300 orders with its newest 20 customers,
-- then the customers missing from those, then the older orders of the new ones; and a search made
-- two. This function gives the same list, in the same order (orderForPick), in one:
--   * no search: the customers of the shop's latest 300 orders that are not cancelled, and its
--     newest customers;
--   * a search: the newest customers whose name or company holds p_term, or whose mobile holds
--     p_phone (the page cleans what was typed: phoneNeedle / searchFilter);
--   * the last dealings first (the last order not cancelled), then those with no order, the
--     newest customer first; p_limit of them (20, at most 50).
-- SECURITY INVOKER: it reads as the staff member, under the same row rules as the page's reads.
-- The shop is app_current_tenant_id(), never the caller's word.
-- New only: one function and one index; nothing changed or removed.

CREATE INDEX IF NOT EXISTS idx_orders_tenant_created ON public.orders (tenant_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.order_customer_pick(p_phone text DEFAULT NULL, p_term text DEFAULT NULL, p_limit integer DEFAULT 20)
 RETURNS TABLE (id uuid, name text, phone text, company_name text, created_at timestamptz, last_order_at timestamptz)
 LANGUAGE sql
 STABLE
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
  WITH shop AS (SELECT public.app_current_tenant_id() AS tid),
  ask AS (
    SELECT NULLIF(btrim(p_phone), '') AS phone, NULLIF(btrim(p_term), '') AS term,
           LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50) AS n
  ),
  picked AS (
    -- A search: the newest customers that match.
    (SELECT c.id AS cid
       FROM public.customers c, shop, ask
      WHERE (ask.phone IS NOT NULL OR ask.term IS NOT NULL)
        AND c.tenant_id = shop.tid
        AND CASE WHEN ask.phone IS NOT NULL THEN c.phone ILIKE '%' || ask.phone || '%'
                 ELSE c.name ILIKE '%' || ask.term || '%' OR c.company_name ILIKE '%' || ask.term || '%' END
      ORDER BY c.created_at DESC
      LIMIT (SELECT n FROM ask))
    UNION
    -- No search: the customers of the latest 300 orders not cancelled ...
    (SELECT latest.customer_id
       FROM (SELECT o.customer_id
               FROM public.orders o, shop
              WHERE o.tenant_id = shop.tid AND o.customer_id IS NOT NULL AND o.status <> 'cancelled'
              ORDER BY o.created_at DESC
              LIMIT 300) latest, ask
      WHERE ask.phone IS NULL AND ask.term IS NULL)
    UNION
    -- ... and the newest customers.
    (SELECT c.id
       FROM public.customers c, shop, ask
      WHERE ask.phone IS NULL AND ask.term IS NULL AND c.tenant_id = shop.tid
      ORDER BY c.created_at DESC
      LIMIT (SELECT n FROM ask))
  )
  SELECT c.id, c.name, c.phone, c.company_name, c.created_at,
         (SELECT max(o.created_at)
            FROM public.orders o
           WHERE o.customer_id = c.id AND o.tenant_id = c.tenant_id AND o.status <> 'cancelled') AS last_order_at
    FROM public.customers c
    JOIN picked ON picked.cid = c.id
    JOIN shop ON c.tenant_id = shop.tid
   ORDER BY 6 DESC NULLS LAST, c.created_at DESC
   LIMIT (SELECT n FROM ask);
$function$;

REVOKE ALL ON FUNCTION public.order_customer_pick(text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.order_customer_pick(text, text, integer) TO authenticated;
