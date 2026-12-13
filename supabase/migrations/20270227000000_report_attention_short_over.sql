-- seen-readings-design-task.md, phase 3 (Q1): «فروقات الكاش حسب الكاشير» shows a
-- cashier's shortages and overages apart. by_cashier.total (sum of the
-- differences) let a shortage of 60 and an overage of 60 read 0.00. Each
-- cashier now also has:
--   short = the negative differences' sum (0 when none)
--   over  = the positive differences' sum (0 when none)
-- total stays as it was, for compatibility; the app no longer shows it.
-- Redefined from supabase/schema/functions/report_attention.sql (the last
-- version); nothing removed, only the two keys added. No other change.

CREATE OR REPLACE FUNCTION public.report_attention(p_from date, p_to date, p_branch_id uuid DEFAULT NULL::uuid, p_now timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c_cash_limit constant numeric := 10;
  c_discount_pct constant numeric := 20;
  v_tenant uuid := public.app_current_tenant_id();
  v_start timestamptz;
  v_end timestamptz;
  v_cash jsonb;
  v_discounts jsonb;
  v_returns jsonb;
  v_alterations jsonb;
  v_ready jsonb;
BEGIN
  IF v_tenant IS NULL OR NOT (public.app_has_permission('dashboard.revenue') OR public.app_has_permission('reports.financial')) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 3660 THEN
    RAISE EXCEPTION 'a period of at most ten years, from before to' USING ERRCODE = '22023';
  END IF;
  p_branch_id := COALESCE(public.app_current_branch_scope(), p_branch_id);
  v_start := p_from::timestamp AT TIME ZONE 'Asia/Riyadh';
  v_end := (p_to + 1)::timestamp AT TIME ZONE 'Asia/Riyadh';

  -- Cash: the closings, by cashier.
  WITH sh AS (
    SELECT s.id, s.staff_id, s.staff_name, (s.end_time AT TIME ZONE 'Asia/Riyadh')::date AS day, s.end_time,
           coalesce(s.discrepancy, 0) AS difference
      FROM public.shifts s
     WHERE s.tenant_id = v_tenant AND s.status = 'closed'
       AND s.end_time >= v_start AND s.end_time < v_end
       AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
  )
  SELECT jsonb_build_object(
    'limit', c_cash_limit,
    'flagged', coalesce((SELECT jsonb_agg(jsonb_build_object('shift_id', f.id, 'staff_id', f.staff_id, 'staff_name', f.staff_name, 'day', f.day, 'difference', f.difference)
                                   ORDER BY abs(f.difference) DESC, f.end_time DESC)
                           FROM sh f WHERE abs(f.difference) > c_cash_limit), '[]'::jsonb),
    'by_cashier', coalesce((SELECT jsonb_agg(jsonb_build_object('staff_id', b.staff_id, 'staff_name', b.staff_name, 'shifts', b.n, 'total', b.total,
                                                                 'short', b.short, 'over', b.over, 'flagged', b.red)
                                      ORDER BY b.staff_name, b.staff_id)
                              FROM (SELECT x.staff_id, min(x.staff_name) AS staff_name, count(*) AS n, sum(x.difference) AS total,
                                           coalesce(sum(x.difference) FILTER (WHERE x.difference < 0), 0) AS short,
                                           coalesce(sum(x.difference) FILTER (WHERE x.difference > 0), 0) AS over,
                                           count(*) FILTER (WHERE abs(x.difference) > c_cash_limit) AS red
                                      FROM sh x GROUP BY x.staff_id) b), '[]'::jsonb))
    INTO v_cash;

  -- Discounts: the big ones, and by employee.
  WITH o AS (
    SELECT o.id, o.order_number, o.created_by, st.name AS staff_name,
           coalesce(o.discount_amount, 0) AS manual, coalesce(o.offer_discount_amount, 0) AS offers,
           o.total_amount - coalesce(o.tax_amount, 0) + coalesce(o.discount_amount, 0) AS before
      FROM public.orders o
      LEFT JOIN public.staff st ON st.id = o.created_by
     WHERE o.tenant_id = v_tenant AND o.status <> 'cancelled' AND NOT coalesce(o.is_test, false)
       AND o.order_date >= v_start AND o.order_date < v_end
       AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
  )
  SELECT jsonb_build_object(
    'limit_pct', c_discount_pct,
    'big', coalesce((SELECT jsonb_agg(jsonb_build_object('order_id', g.id, 'order_number', g.order_number, 'staff_id', g.created_by, 'staff_name', g.staff_name,
                                                          'discount', g.manual, 'pct', round(g.manual * 100 / g.before, 1))
                                      ORDER BY g.manual / g.before DESC, g.order_number)
                       FROM o g WHERE g.before > 0 AND g.manual * 100 / g.before > c_discount_pct), '[]'::jsonb),
    'by_staff', coalesce((SELECT jsonb_agg(jsonb_build_object('staff_id', b.created_by, 'staff_name', b.staff_name, 'orders', b.n,
                                                               'manual', b.manual, 'offers', b.offers,
                                                               'pct', CASE WHEN b.before > 0 THEN round(b.manual * 100 / b.before, 1) END)
                                           ORDER BY b.manual + b.offers DESC, b.staff_name NULLS LAST)
                            FROM (SELECT x.created_by, min(x.staff_name) AS staff_name, count(*) AS n, sum(x.manual) AS manual,
                                         sum(x.offers) AS offers, sum(x.before) AS before
                                    FROM o x GROUP BY x.created_by
                                  HAVING sum(x.manual) + sum(x.offers) > 0) b), '[]'::jsonb))
    INTO v_discounts;

  -- Returns in the period.
  SELECT jsonb_build_object('count', count(*), 'total', coalesce(sum(sr.total_amount), 0))
    INTO v_returns
    FROM public.sales_returns sr
    JOIN public.orders o ON o.id = sr.order_id
   WHERE sr.tenant_id = v_tenant AND NOT coalesce(o.is_test, false)
     AND sr.returned_at >= v_start AND sr.returned_at < v_end
     AND (p_branch_id IS NULL OR o.branch_id = p_branch_id);

  -- Sent back for alteration.
  SELECT coalesce(jsonb_agg(jsonb_build_object('order_id', o.id, 'order_number', o.order_number, 'tailor_id', a.tailor_id,
                                               'tailor_name', t.name, 'reason', a.reason)
                            ORDER BY a.created_at DESC, o.order_number), '[]'::jsonb)
    INTO v_alterations
    FROM public.order_alterations a
    JOIN public.orders o ON o.id = a.order_id
    LEFT JOIN public.staff t ON t.id = a.tailor_id
   WHERE a.tenant_id = v_tenant AND NOT coalesce(o.is_test, false)
     AND a.created_at >= v_start AND a.created_at < v_end
     AND (p_branch_id IS NULL OR o.branch_id = p_branch_id);

  -- Brought to «جاهز», by tailor.
  SELECT coalesce(jsonb_agg(jsonb_build_object('tailor_id', r.tailor_id, 'tailor_name', r.tailor_name, 'orders', r.n)
                            ORDER BY r.n DESC, r.tailor_name), '[]'::jsonb)
    INTO v_ready
    FROM (SELECT o.assigned_tailor_id AS tailor_id, min(t.name) AS tailor_name, count(DISTINCT o.id) AS n
            FROM public.orders o
            JOIN public.order_history h ON h.order_id = o.id AND h.status = 'ready'
            LEFT JOIN public.staff t ON t.id = o.assigned_tailor_id
           WHERE o.tenant_id = v_tenant AND o.status <> 'cancelled' AND NOT coalesce(o.is_test, false)
             AND o.assigned_tailor_id IS NOT NULL
             AND h.updated_at >= v_start AND h.updated_at < v_end
             AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
           GROUP BY o.assigned_tailor_id) r;

  RETURN jsonb_build_object('from', p_from, 'to', p_to, 'cash', v_cash, 'discounts', v_discounts,
                            'returns', v_returns, 'alterations', v_alterations, 'tailors_ready', v_ready);
END;
$function$;
