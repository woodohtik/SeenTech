-- seen-open-verticals-task.md, wave 3 (item 6): partial deliveries.
--
--   * public.order_deliveries: an order's delivery notes -- the number, when,
--     who received it, a note, and the quantity of each line and size.
--     Staff read them (orders.view); only record_partial_delivery writes.
--   * order_delivery_remaining: what is left of each line and size -- a
--     line's size matrix (attributes.size_matrix), else its quantity --
--     less what the notes delivered.
--   * record_partial_delivery: a note, never more than what is left
--     (orders.update_status or orders.edit), noted in the history. The
--     order's stage and its invoice are as before (a full invoice).
--
-- Test: supabase/tests/partial_deliveries_test.sql
-- Rollback: supabase/rollbacks/20270126_partial_deliveries.down.sql

CREATE TABLE IF NOT EXISTS public.order_deliveries (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id     uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  number       integer NOT NULL,
  delivered_at timestamptz NOT NULL DEFAULT now(),
  received_by  text NOT NULL CHECK (length(btrim(received_by)) BETWEEN 2 AND 120),
  note         text CHECK (note IS NULL OR length(note) <= 1000),
  lines        jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array'),
  created_by   uuid,
  UNIQUE (order_id, number)
);
ALTER TABLE public.order_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_deliveries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS order_deliveries_read ON public.order_deliveries;
CREATE POLICY order_deliveries_read ON public.order_deliveries FOR SELECT
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('orders.view')));
GRANT SELECT ON public.order_deliveries TO authenticated;

CREATE OR REPLACE FUNCTION public.order_delivery_remaining(p_order_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH own AS (
    SELECT o.id FROM public.orders o
     WHERE o.id = p_order_id AND (o.tenant_id = public.app_current_tenant_id() OR public.app_is_super_admin())
  ), ordered AS (
    SELECT i.id AS line_id, NULLIF(c->>'size', '') AS size, floor((c->>'qty')::numeric)::int AS qty, i.created_at, t.ord
      FROM public.order_items i JOIN own ON own.id = i.order_id,
           jsonb_array_elements(CASE WHEN jsonb_typeof(i.attributes->'size_matrix') = 'array' THEN i.attributes->'size_matrix' ELSE '[]'::jsonb END) WITH ORDINALITY AS t(c, ord)
     WHERE i.type = 'custom' AND COALESCE((c->>'qty')::numeric, 0) >= 1
    UNION ALL
    SELECT i.id, NULL, floor(i.quantity)::int, i.created_at, 0
      FROM public.order_items i JOIN own ON own.id = i.order_id
     WHERE i.type = 'custom'
       AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(i.attributes->'size_matrix') = 'array' THEN i.attributes->'size_matrix' ELSE '[]'::jsonb END) c
                        WHERE COALESCE((c->>'qty')::numeric, 0) >= 1)
  ), delivered AS (
    SELECT (x->>'line_id')::uuid AS line_id, NULLIF(x->>'size', '') AS size, sum((x->>'qty')::int) AS qty
      FROM public.order_deliveries d JOIN own ON own.id = d.order_id, jsonb_array_elements(d.lines) x
     GROUP BY 1, 2
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('line_id', o.line_id, 'size', o.size, 'qty', o.qty - COALESCE(dl.qty, 0))
                            ORDER BY o.created_at, o.line_id, o.ord), '[]'::jsonb)
    FROM ordered o LEFT JOIN delivered dl ON dl.line_id = o.line_id AND dl.size IS NOT DISTINCT FROM o.size;
$$;

CREATE OR REPLACE FUNCTION public.record_partial_delivery(p_order_id uuid, p_lines jsonb, p_received_by text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_staff uuid := public.app_current_staff_id();
  v_status order_status;
  v_name text := btrim(COALESCE(p_received_by, ''));
  v_remaining jsonb;
  v_number int;
  r record;
  v_left int;
BEGIN
  IF v_tenant IS NULL OR NOT (public.app_has_permission('orders.update_status') OR public.app_has_permission('orders.edit')) THEN
    RAISE EXCEPTION 'لا تملك صلاحية تسليم الطلب' USING ERRCODE = '42501';
  END IF;
  SELECT status INTO v_status FROM public.orders WHERE id = p_order_id AND tenant_id = v_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  IF length(v_name) < 2 OR length(v_name) > 120 THEN RAISE EXCEPTION 'اسم المستلم مطلوب' USING ERRCODE = '22023'; END IF;
  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' THEN RAISE EXCEPTION 'أسطر التسليم غير صحيحة' USING ERRCODE = '22023'; END IF;

  v_remaining := public.order_delivery_remaining(p_order_id);
  FOR r IN
    SELECT (x->>'line_id')::uuid AS line_id, NULLIF(x->>'size', '') AS size, sum(floor((x->>'qty')::numeric))::int AS qty
      FROM jsonb_array_elements(p_lines) x
     WHERE COALESCE((x->>'qty')::numeric, 0) <> 0
     GROUP BY 1, 2
  LOOP
    IF r.qty < 1 THEN RAISE EXCEPTION 'الكمية غير صالحة' USING ERRCODE = '22023'; END IF;
    SELECT (y->>'qty')::int INTO v_left FROM jsonb_array_elements(v_remaining) y
     WHERE (y->>'line_id')::uuid = r.line_id AND NULLIF(y->>'size', '') IS NOT DISTINCT FROM r.size;
    IF v_left IS NULL THEN RAISE EXCEPTION 'سطر ليس من هذا الطلب' USING ERRCODE = '22023'; END IF;
    IF r.qty > v_left THEN
      RAISE EXCEPTION 'الكمية (%) أكبر من المتبقي (%)', r.qty, v_left USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_lines) x WHERE COALESCE((x->>'qty')::numeric, 0) >= 1) THEN
    RAISE EXCEPTION 'سند التسليم فاضي' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('order_deliveries:' || p_order_id::text));
  SELECT COALESCE(max(number), 0) + 1 INTO v_number FROM public.order_deliveries WHERE order_id = p_order_id;
  INSERT INTO public.order_deliveries (tenant_id, order_id, number, received_by, note, lines, created_by)
  SELECT v_tenant, p_order_id, v_number, v_name, NULLIF(btrim(COALESCE(p_note, '')), ''),
         (SELECT jsonb_agg(jsonb_build_object('line_id', x->>'line_id', 'size', NULLIF(x->>'size', ''), 'qty', floor((x->>'qty')::numeric)::int))
            FROM jsonb_array_elements(p_lines) x WHERE COALESCE((x->>'qty')::numeric, 0) >= 1),
         v_staff;
  INSERT INTO public.order_history (tenant_id, order_id, status, notes, updated_by_staff, updated_by_name)
  VALUES (v_tenant, p_order_id, v_status, 'سند تسليم جزئي رقم ' || v_number || ' — استلمه ' || v_name, v_staff,
          COALESCE((SELECT name FROM public.staff WHERE id = v_staff), 'Staff'));
  RETURN jsonb_build_object('number', v_number, 'remaining', public.order_delivery_remaining(p_order_id));
END $$;

REVOKE ALL ON FUNCTION public.order_delivery_remaining(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.order_delivery_remaining(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.record_partial_delivery(uuid, jsonb, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_partial_delivery(uuid, jsonb, text, text) TO authenticated;
