-- seen-live-audit-round2-2026-12-02-task.md, M5 and M6 (found on staging):
-- the dashboard showed «Total Revenue 60» for a 60 sale returned in full (the
-- reports said 0), and «Active Customers 2» for a shop with one customer --
-- the walk-in sale's empty customer counted as one.
-- Redefined from supabase/schema/functions/get_dashboard_stats.sql. Nothing
-- removed: 'paid' takes off the period's refunds, 'active_customers' skips
-- the empty customer.
-- Rollback: supabase/rollbacks/20270204_dashboard_returns_customers.down.sql

CREATE OR REPLACE FUNCTION public.get_dashboard_stats(p_tenant_id uuid, p_branch_id uuid DEFAULT NULL::uuid, p_ranges jsonb DEFAULT '[]'::jsonb, p_filter jsonb DEFAULT NULL::jsonb, p_active_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ranges jsonb;
  v_filtered jsonb;
  v_totals jsonb;
  v_low_stock int;
  v_done text[];
  f_s timestamptz;
  f_e timestamptz;
  f_inc boolean;
BEGIN
  IF p_tenant_id IS NULL THEN
    RETURN NULL;
  END IF;
  IF jsonb_typeof(coalesce(p_ranges, '[]'::jsonb)) <> 'array' OR jsonb_array_length(coalesce(p_ranges, '[]'::jsonb)) > 200 THEN
    RAISE EXCEPTION 'p_ranges must be an array of at most 200 ranges' USING ERRCODE = '22023';
  END IF;

  IF p_filter IS NOT NULL THEN
    f_s := (p_filter ->> 's')::timestamptz;
    f_e := (p_filter ->> 'e')::timestamptz;
    f_inc := coalesce((p_filter ->> 'inc')::boolean, true);
  END IF;

  -- The vertical's ready / delivered stage keys (+ the enum's, as before).
  SELECT ARRAY['delivered', 'ready'] || coalesce(array_agg(s.stage_key), ARRAY[]::text[])
    INTO v_done
    FROM public.tenants t
    JOIN public.vertical_workflow_stages s ON s.vertical_key = t.vertical
   WHERE t.id = p_tenant_id AND s.phase IN ('ready', 'delivered');

  -- Per requested range: orders, money taken, still-open orders, new
  -- customers. One pass over the orders and one over the customers.
  WITH rg AS (
    SELECT x.ord, (x.v ->> 's')::timestamptz AS s, (x.v ->> 'e')::timestamptz AS e,
           coalesce((x.v ->> 'inc')::boolean, false) AS inc
      FROM jsonb_array_elements(coalesce(p_ranges, '[]'::jsonb)) WITH ORDINALITY AS x(v, ord)
  ),
  d AS MATERIALIZED (
    SELECT at, phase, paid FROM public.dashboard_order_rows(p_tenant_id, p_branch_id)
  ),
  ro AS (
    SELECT rg.ord, count(d.at) AS orders, coalesce(sum(d.paid), 0) AS paid,
           count(d.at) FILTER (WHERE d.phase NOT IN ('delivered', 'ready')) AS pending
      FROM rg LEFT JOIN d ON d.at >= rg.s AND (d.at < rg.e OR (rg.inc AND d.at = rg.e))
     GROUP BY rg.ord
  ),
  rc AS (
    SELECT rg.ord, count(c.id) AS customers
      FROM rg LEFT JOIN public.customers c
        ON c.tenant_id = p_tenant_id AND c.created_at IS NOT NULL
       AND c.created_at >= rg.s AND (c.created_at < rg.e OR (rg.inc AND c.created_at = rg.e))
     GROUP BY rg.ord
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'orders', ro.orders, 'paid', ro.paid, 'pending', ro.pending, 'customers', rc.customers
         ) ORDER BY ro.ord), '[]'::jsonb)
    INTO v_ranges
    FROM ro JOIN rc ON rc.ord = ro.ord;

  -- The selected period (or all time): the cards' figures.
  WITH f AS MATERIALIZED (
    SELECT * FROM public.dashboard_order_rows(p_tenant_id, p_branch_id) d
     WHERE p_filter IS NULL OR (d.at >= f_s AND (d.at < f_e OR (f_inc AND d.at = f_e)))
  ),
  done AS (
    SELECT f.at, public.dashboard_order_completed_at(f.notes, v_done) AS done_at
      FROM f WHERE f.phase IN ('delivered', 'ready')
  ),
  per_customer AS (
    SELECT f.customer_id, count(*) AS n FROM f WHERE f.customer_id <> '' GROUP BY f.customer_id
  )
  SELECT jsonb_build_object(
    'orders', (SELECT count(*) FROM f),
    -- M5 (round 2): refunds made in the period come off it (a sale returned in
    -- full was still revenue on the dashboard; the reports already took it off).
    'paid', (SELECT coalesce(sum(paid), 0) FROM f)
            - (SELECT coalesce(sum(sr.refunded_amount), 0)
                 FROM public.sales_returns sr
                 JOIN public.orders o ON o.id = sr.order_id
                WHERE sr.tenant_id = p_tenant_id
                  AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
                  AND NOT COALESCE(o.is_test, false)
                  AND (p_filter IS NULL OR (sr.returned_at >= f_s AND (sr.returned_at < f_e OR (f_inc AND sr.returned_at = f_e))))),
    'remaining', (SELECT coalesce(sum(remaining), 0) FROM f),
    'pending', (SELECT count(*) FROM f WHERE phase NOT IN ('delivered', 'ready')),
    'customers', (SELECT count(*) FROM public.customers c
                   WHERE c.tenant_id = p_tenant_id
                     AND (p_filter IS NULL
                          OR (c.created_at IS NOT NULL AND c.created_at >= f_s
                              AND (c.created_at < f_e OR (f_inc AND c.created_at = f_e))))),
    'completion_hours', (SELECT coalesce(sum(extract(epoch FROM (done_at - at)) / 3600.0), 0)
                           FROM done WHERE done_at > at),
    'completion_count', (SELECT count(*) FROM done WHERE done_at > at),
    -- M6 (round 2): a walk-in sale (no customer) is not a customer.
    'active_customers', (SELECT count(DISTINCT customer_id) FROM f
                          WHERE customer_id <> '' AND (p_active_since IS NULL OR at >= p_active_since)),
    'customers_with_orders', (SELECT count(*) FROM per_customer),
    'repeat_customers', (SELECT count(*) FROM per_customer WHERE n > 1),
    'status_counts', (SELECT coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb)
                        FROM (SELECT status, count(*) AS n FROM f GROUP BY status) s)
  ) INTO v_filtered;

  -- Whole-history figures the page shows regardless of the period.
  SELECT jsonb_build_object(
    'orders', count(*),
    'in_progress', count(*) FILTER (WHERE phase NOT IN ('delivered', 'ready', 'cancelled')),
    'measurements_taken', count(*) FILTER (WHERE phase = 'received'),
    'ready', count(*) FILTER (WHERE phase = 'ready')
  ) INTO v_totals FROM public.dashboard_order_rows(p_tenant_id, p_branch_id);

  SELECT count(*) INTO v_low_stock
    FROM public.inventory_items i
    LEFT JOIN LATERAL (
      SELECT coalesce(sum(bi.quantity), 0) AS qty
        FROM public.branch_inventory bi
       WHERE bi.item_id = i.id AND bi.tenant_id = p_tenant_id
    ) q ON true
   WHERE i.tenant_id = p_tenant_id
     AND q.qty <= coalesce(i.min_threshold, 0);

  -- seen-permissions-fix-task.md Phase 5: amounts taken / still due only for
  -- whoever may see revenue; the counts stay.
  IF NOT (public.app_has_permission('dashboard.revenue') OR public.app_has_permission('reports.financial')) THEN
    SELECT coalesce(jsonb_agg(r.v || jsonb_build_object('paid', NULL) ORDER BY r.ord), '[]'::jsonb)
      INTO v_ranges
      FROM jsonb_array_elements(coalesce(v_ranges, '[]'::jsonb)) WITH ORDINALITY AS r(v, ord);
    v_filtered := coalesce(v_filtered, '{}'::jsonb) || jsonb_build_object('paid', NULL, 'remaining', NULL);
  END IF;

  RETURN jsonb_build_object(
    'ranges', v_ranges,
    'filtered', v_filtered,
    'totals', v_totals,
    'low_stock', v_low_stock,
    'customers_total', (SELECT count(*) FROM public.customers c WHERE c.tenant_id = p_tenant_id)
  );
END;
$function$;
