-- seen-live-audit-round5-2026-12-03-task.md, M3 (founder question 3): the
-- measurement visit booked from a quote now moves to the order the quote
-- becomes. Redefined from supabase/schema/functions/convert_quote_to_order.sql;
-- one statement added, none removed. Same signature, so its grants stay.

CREATE OR REPLACE FUNCTION public.convert_quote_to_order(p_quote_id uuid, p_operation_id uuid, p_paid numeric, p_delivery_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_payment_method text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  q record;
  v_first text;
  v_items jsonb;
  v_result jsonb;
BEGIN
  IF v_tenant IS NULL OR NOT public.app_has_permission('orders.create') THEN
    RAISE EXCEPTION 'لا تملك صلاحية إنشاء الطلبات' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO q FROM public.quotes WHERE id = p_quote_id AND tenant_id = v_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  IF q.status <> 'approved' OR q.order_id IS NOT NULL THEN
    RAISE EXCEPTION 'العرض غير معتمد أو تحوّل لطلب من قبل' USING ERRCODE = '22023';
  END IF;
  IF q.customer_id IS NULL THEN
    RAISE EXCEPTION 'العميل مطلوب' USING ERRCODE = '22023';
  END IF;
  SELECT s.stage_key INTO v_first FROM public.vertical_workflow_stages s
    JOIN public.tenants t ON t.vertical = s.vertical_key
   WHERE t.id = v_tenant AND s.phase = 'received' ORDER BY s.sort LIMIT 1;
  SELECT coalesce(jsonb_agg(CASE WHEN l.kind = 'service' AND l.item_id IS NOT NULL
      THEN jsonb_build_object('service_id', l.item_id, 'quantity', l.quantity, 'price', round(l.price * (1 - l.discount_percent / 100), 2))
      ELSE jsonb_build_object('garment_type', COALESCE(NULLIF(l.garment_type, ''), l.name), 'quantity', l.quantity, 'price', round(l.price * (1 - l.discount_percent / 100), 2),
                              'fabric', COALESCE(l.fabric, ''), 'fabric_id', COALESCE(l.fabric_id::text, ''),
                              'consumed_meters', l.consumed_meters, 'attributes', l.attributes)
      END ORDER BY l.sort), '[]'::jsonb)
    INTO v_items
    FROM public.quote_lines l
   WHERE l.quote_id = q.id AND (l.option_key IS NULL OR l.option_key IS NOT DISTINCT FROM q.chosen_option);
  v_result := public.create_tailoring_order(p_operation_id,
    jsonb_build_object('customer_id', q.customer_id, 'status_key', v_first, 'paid_amount', GREATEST(COALESCE(p_paid, 0), 0),
                       'payment_method', COALESCE(NULLIF(p_payment_method, ''), 'cash'),
                       'delivery_date', COALESCE(p_delivery_date::text, ''), 'notes', 'من عرض السعر رقم ' || q.quote_number,
                       'history_note', 'من عرض السعر رقم ' || q.quote_number),
    v_items);
  UPDATE public.quotes SET status = 'converted', order_id = p_operation_id, updated_at = now() WHERE id = q.id;
  -- Round 5 M3: the measurement visit booked from the quote belongs to the order now.
  UPDATE public.appointments SET order_id = p_operation_id
   WHERE id = q.appointment_id AND tenant_id = v_tenant AND order_id IS NULL;
  RETURN v_result;
END $function$;

