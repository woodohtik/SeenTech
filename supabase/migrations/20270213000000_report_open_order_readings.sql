-- seen-reports-by-role-study.md, phase 5 (ف11), slice 5a: the open orders'
-- readings, one definition, in the database. The home pages counted them in
-- the browser from every open order (utils/homeReadings.ts); they read this.
--
--  * «اليوم» is Riyadh's day; a delivery date is its stored calendar day
--    (the date picker stores midnight UTC).
--  * Open: not delivered nor cancelled (by the vertical's phase), test orders
--    left out (P6, MONEY-13).
--  * «متأخر»: a delivery date before today (ف1, question 3).
--  * «جاهز وما انستلم»: ready since a day at least p_ready_days before today
--    (question 4: 3), from the order's latest «ready» history row.
--  * Each reading carries its orders' ids (by order number), so its list
--    opens on the same definition.
--  * For whoever has dashboard.orders (the counter, managers, the owner; not
--    the tailor); a branch manager's are their branch's (phase 2).
--
-- Rollback: supabase/rollbacks/20270213_report_open_order_readings.down.sql

CREATE OR REPLACE FUNCTION public.report_open_order_readings(
  p_branch_id uuid DEFAULT NULL,
  p_now timestamptz DEFAULT now(),
  p_ready_days integer DEFAULT 3
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_vertical text;
  v_today date;
  v_cutoff date;
  v_out jsonb;
BEGIN
  IF v_tenant IS NULL OR NOT public.app_has_permission('dashboard.orders') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_ready_days IS NULL OR p_ready_days < 0 OR p_ready_days > 365 THEN
    RAISE EXCEPTION 'p_ready_days must be 0..365' USING ERRCODE = '22023';
  END IF;
  p_branch_id := COALESCE(public.app_current_branch_scope(), p_branch_id);
  v_today := (coalesce(p_now, now()) AT TIME ZONE 'Asia/Riyadh')::date;
  v_cutoff := v_today - p_ready_days;
  SELECT t.vertical INTO v_vertical FROM public.tenants t WHERE t.id = v_tenant;

  WITH o AS MATERIALIZED (
    SELECT x.* FROM (
      SELECT o.id, o.order_number, o.assigned_tailor_id AS tailor_id,
             coalesce(o.status_key, o.status::text) AS stage,
             public.order_phase(v_vertical, o.status_key, o.status::text) AS phase,
             (o.delivery_date AT TIME ZONE 'UTC')::date AS due,
             coalesce(o.remaining_amount, 0)::numeric AS remaining
        FROM public.orders o
       WHERE o.tenant_id = v_tenant
         AND (p_branch_id IS NULL OR o.branch_id = p_branch_id)
         AND o.status NOT IN ('delivered', 'cancelled')
         AND NOT coalesce(o.is_test, false)
    ) x
     WHERE x.phase NOT IN ('delivered', 'cancelled')
  ),
  since AS (
    SELECT h.order_id, max(h.updated_at) AS at
      FROM public.order_history h
      JOIN o ON o.id = h.order_id AND o.phase = 'ready'
     WHERE h.tenant_id = v_tenant AND h.status = 'ready'
     GROUP BY h.order_id
  ),
  stages AS (
    SELECT s.stage_key, s.sort
      FROM public.vertical_workflow_stages s
     WHERE s.vertical_key = v_vertical AND s.phase IN ('received', 'in_progress')
  ),
  late_by AS (
    SELECT o.tailor_id, count(*) AS n FROM o WHERE o.due < v_today GROUP BY o.tailor_id
  ),
  wl AS (
    SELECT o.tailor_id, o.stage, st.sort, count(*) AS n,
           sum(count(*)) OVER (PARTITION BY o.tailor_id) AS total
      FROM o JOIN stages st ON st.stage_key = o.stage
     GROUP BY o.tailor_id, o.stage, st.sort
  )
  SELECT jsonb_build_object(
    'today', v_today,
    'due_today', jsonb_build_object(
      'ids', coalesce((SELECT jsonb_agg(o.id ORDER BY o.order_number, o.id) FROM o WHERE o.due = v_today), '[]'::jsonb),
      'ready', (SELECT count(*) FROM o WHERE o.due = v_today AND o.phase = 'ready')),
    'ready_due_today', jsonb_build_object(
      'ids', coalesce((SELECT jsonb_agg(o.id ORDER BY o.order_number, o.id) FROM o WHERE o.due = v_today AND o.phase = 'ready'), '[]'::jsonb),
      'remaining', (SELECT coalesce(sum(o.remaining), 0) FROM o WHERE o.due = v_today AND o.phase = 'ready')),
    'late', jsonb_build_object(
      'ids', coalesce((SELECT jsonb_agg(o.id ORDER BY o.order_number, o.id) FROM o WHERE o.due < v_today), '[]'::jsonb),
      'by_tailor', coalesce((SELECT jsonb_agg(jsonb_build_object('tailor_id', l.tailor_id, 'count', l.n)
                                              ORDER BY (l.tailor_id IS NULL), l.n DESC, l.tailor_id) FROM late_by l), '[]'::jsonb)),
    'ready_not_collected', jsonb_build_object(
      'ids', coalesce((SELECT jsonb_agg(o.id ORDER BY o.order_number, o.id)
                         FROM o JOIN since s ON s.order_id = o.id
                        WHERE (s.at AT TIME ZONE 'Asia/Riyadh')::date <= v_cutoff), '[]'::jsonb),
      'remaining', (SELECT coalesce(sum(o.remaining), 0)
                      FROM o JOIN since s ON s.order_id = o.id
                     WHERE (s.at AT TIME ZONE 'Asia/Riyadh')::date <= v_cutoff),
      'days', p_ready_days),
    'collect_on_delivery', jsonb_build_object(
      'ids', coalesce((SELECT jsonb_agg(o.id ORDER BY o.order_number, o.id) FROM o WHERE o.phase = 'ready' AND o.remaining > 0), '[]'::jsonb),
      'remaining', (SELECT coalesce(sum(o.remaining), 0) FROM o WHERE o.phase = 'ready' AND o.remaining > 0)),
    'workshop_load', coalesce((SELECT jsonb_agg(jsonb_build_object('tailor_id', l.tailor_id, 'stage_key', l.stage, 'count', l.n)
                                                ORDER BY (l.tailor_id IS NULL), l.total DESC, l.tailor_id, l.sort) FROM wl l), '[]'::jsonb)
  ) INTO v_out;
  RETURN v_out;
END;
$function$;

REVOKE ALL ON FUNCTION public.report_open_order_readings(uuid, timestamptz, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_open_order_readings(uuid, timestamptz, integer) TO authenticated, service_role;
