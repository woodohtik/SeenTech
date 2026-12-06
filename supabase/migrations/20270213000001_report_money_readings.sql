-- seen-reports-by-role-study.md, phase 5 (ف11), slice 5b: a period's money
-- readings, one definition, in the database (section 2). The home pages
-- summed rows in the browser (components/home/useHomeData.ts loadMoney,
-- utils/accountantReadings.ts debtAging); they read this.
--
--  * The period: Riyadh days p_from..p_to, both whole (as
--    get_tenant_financial_summary). Test and cancelled orders left out.
--  * Net sales = sales - returns, with tax and before it (P6, MONEY-13).
--  * Money in: payments received in the period, by method.
--  * Owed: what is owed now, aged from today -- from the delivery day if
--    delivered, else the order's day: 0-30, 31-60, over 60 days. A balance
--    on a past day is not kept, so it does not follow the period.
--  * On time: delivered in the period (its first «delivered» row) on or
--    before its delivery day. Turnaround: order to delivery, days, average.
--  * Returning customers: the period's customers with an order before it.
--  * For reports.view or dashboard.view; the money (not the counts) only
--    with dashboard.revenue or reports.financial. A branch manager's are
--    their branch's (phase 2).
--
-- Rollback: supabase/rollbacks/20270213_report_money_readings.down.sql

CREATE OR REPLACE FUNCTION public.report_money_readings(
  p_from date,
  p_to date,
  p_branch_id uuid DEFAULT NULL,
  p_now timestamptz DEFAULT now()
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_vertical text;
  v_money boolean;
  v_start timestamptz;
  v_end timestamptz;
  v_today date;
  v_sales jsonb;
  v_discounts jsonb;
  v_collected jsonb;
  v_owed jsonb;
  v_on_time jsonb;
  v_turnaround numeric;
  v_customers jsonb;
BEGIN
  IF v_tenant IS NULL OR NOT (public.app_has_permission('reports.view') OR public.app_has_permission('dashboard.view')) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 3660 THEN
    RAISE EXCEPTION 'a period of at most ten years, from before to' USING ERRCODE = '22023';
  END IF;
  v_money := public.app_has_permission('dashboard.revenue') OR public.app_has_permission('reports.financial');
  p_branch_id := COALESCE(public.app_current_branch_scope(), p_branch_id);
  v_start := p_from::timestamp AT TIME ZONE 'Asia/Riyadh';
  v_end := (p_to + 1)::timestamp AT TIME ZONE 'Asia/Riyadh';
  v_today := (coalesce(p_now, now()) AT TIME ZONE 'Asia/Riyadh')::date;
  SELECT t.vertical INTO v_vertical FROM public.tenants t WHERE t.id = v_tenant;

  -- Sales and returns.
  WITH s AS (
    SELECT count(*) AS n, coalesce(sum(o.total_amount), 0) AS gross, coalesce(sum(o.tax_amount), 0) AS tax,
           coalesce(sum(o.discount_amount), 0) AS manual, coalesce(sum(o.offer_discount_amount), 0) AS offers
      FROM public.orders o
     WHERE o.tenant_id = v_tenant AND o.status <> 'cancelled' AND NOT coalesce(o.is_test, false)
       AND o.order_date >= v_start AND o.order_date < v_end
       AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
  ), r AS (
    SELECT coalesce(sum(sr.total_amount), 0) AS total,
           coalesce(sum(sr.total_amount - round(sr.total_amount / (1 + coalesce(o.tax_rate, 0)), 2)), 0) AS tax
      FROM public.sales_returns sr
      JOIN public.orders o ON o.id = sr.order_id
     WHERE sr.tenant_id = v_tenant AND NOT coalesce(o.is_test, false)
       AND sr.returned_at >= v_start AND sr.returned_at < v_end
       AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
  )
  SELECT jsonb_build_object(
           'orders', s.n, 'gross', s.gross, 'tax', s.tax, 'returns', r.total, 'returns_tax', r.tax,
           'net', s.gross - r.total, 'net_ex_tax', (s.gross - s.tax) - (r.total - r.tax),
           'avg_order', CASE WHEN s.n > 0 THEN round((s.gross - r.total) / s.n, 2) END),
         jsonb_build_object('manual', s.manual, 'offers', s.offers)
    INTO v_sales, v_discounts
    FROM s, r;

  -- Money in, by method.
  WITH p AS (
    SELECT p.method::text AS method, sum(p.amount) AS amount
      FROM public.payments p
      LEFT JOIN public.orders o ON o.id = p.order_id
      LEFT JOIN public.shifts sh ON sh.id = p.shift_id
     WHERE p.tenant_id = v_tenant AND NOT coalesce(o.is_test, false)
       AND p.received_at >= v_start AND p.received_at < v_end
       AND (p_branch_id IS NULL OR coalesce(o.branch_id, sh.branch_id) = p_branch_id)
     GROUP BY p.method
  )
  SELECT jsonb_build_object('total', coalesce(sum(p.amount), 0),
                            'by_method', coalesce(jsonb_object_agg(p.method, p.amount) FILTER (WHERE p.method IS NOT NULL), '{}'::jsonb))
    INTO v_collected
    FROM p;

  -- Owed now, by age.
  WITH d AS (
    SELECT o.remaining_amount AS owed,
           v_today - CASE WHEN public.order_phase(v_vertical, o.status_key, o.status::text) = 'delivered'
                          THEN (o.delivery_date AT TIME ZONE 'UTC')::date
                          ELSE (o.order_date AT TIME ZONE 'Asia/Riyadh')::date END AS days
      FROM public.orders o
     WHERE o.tenant_id = v_tenant AND o.status <> 'cancelled' AND NOT coalesce(o.is_test, false)
       AND o.remaining_amount > 0
       AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
  )
  SELECT jsonb_build_object('as_of', v_today, 'total', coalesce(sum(d.owed), 0),
                            'd0_30', coalesce(sum(d.owed) FILTER (WHERE d.days <= 30), 0),
                            'd31_60', coalesce(sum(d.owed) FILTER (WHERE d.days > 30 AND d.days <= 60), 0),
                            'd61_plus', coalesce(sum(d.owed) FILTER (WHERE d.days > 60), 0))
    INTO v_owed
    FROM d;

  -- Delivered in the period: on time, and how long it took.
  WITH h AS (
    SELECT o.id, o.order_date, (o.delivery_date AT TIME ZONE 'UTC')::date AS due, min(x.updated_at) AS at
      FROM public.orders o
      JOIN public.order_history x ON x.order_id = o.id AND x.status = 'delivered'
     WHERE o.tenant_id = v_tenant AND o.status <> 'cancelled' AND NOT coalesce(o.is_test, false)
       AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
     GROUP BY o.id, o.order_date, o.delivery_date
  ), dl AS (
    SELECT * FROM h WHERE h.at >= v_start AND h.at < v_end
  )
  SELECT jsonb_build_object('delivered', count(*), 'on_time', count(*) FILTER (WHERE (dl.at AT TIME ZONE 'Asia/Riyadh')::date <= dl.due)),
         round(avg(extract(epoch FROM dl.at - dl.order_date) / 86400)::numeric, 1)
    INTO v_on_time, v_turnaround
    FROM dl;

  -- The period's customers, and those who had come before.
  WITH c AS (
    SELECT DISTINCT o.customer_id
      FROM public.orders o
     WHERE o.tenant_id = v_tenant AND o.status <> 'cancelled' AND NOT coalesce(o.is_test, false)
       AND o.customer_id IS NOT NULL
       AND o.order_date >= v_start AND o.order_date < v_end
       AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
  )
  SELECT jsonb_build_object('total', count(*),
           'returning', count(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM public.orders b
               WHERE b.tenant_id = v_tenant AND b.customer_id = c.customer_id
                 AND b.status <> 'cancelled' AND NOT coalesce(b.is_test, false)
                 AND b.order_date < v_start)))
    INTO v_customers
    FROM c;

  IF NOT v_money THEN
    v_sales := jsonb_build_object('orders', v_sales -> 'orders', 'gross', NULL, 'tax', NULL, 'returns', NULL, 'returns_tax', NULL,
                                  'net', NULL, 'net_ex_tax', NULL, 'avg_order', NULL);
    v_discounts := NULL; v_collected := NULL; v_owed := NULL;
  END IF;

  RETURN jsonb_build_object(
    'from', p_from, 'to', p_to,
    'sales', v_sales,
    'discounts', v_discounts,
    'collected', v_collected,
    'receivables', v_owed,
    'on_time', v_on_time,
    'turnaround_days', v_turnaround,
    'customers', v_customers
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.report_money_readings(date, date, uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_money_readings(date, date, uuid, timestamptz) TO authenticated, service_role;
