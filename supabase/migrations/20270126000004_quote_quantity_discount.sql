-- seen-open-verticals-task.md, wave 3 (item 2): quotes for the specialty
-- vertical, with a quantity discount per line (200 shirts at 50 less 10%).
--
--   * quote_lines.discount_percent (0..100).
--   * quote_public_view and convert_quote_to_order, redefined from their
--     snapshots: a line's price is its price less its discount, in the
--     link's totals and lines (with the list price and the discount beside
--     it) and on the order it becomes. Nothing else changed.
--
-- Test: supabase/tests/quote_quantity_discount_test.sql
-- Rollback: supabase/rollbacks/20270126_quote_quantity_discount.down.sql

ALTER TABLE public.quote_lines ADD COLUMN IF NOT EXISTS discount_percent numeric NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100);

CREATE OR REPLACE FUNCTION public.quote_public_view(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  q record;
  v_enabled boolean; v_type text; v_rate_pct numeric; v_rate numeric;
  v_options jsonb := '[]'::jsonb;
  v_key text;
  v_doc jsonb;
  v_status text;
BEGIN
  SELECT * INTO q FROM public.quotes WHERE token = p_token;
  IF NOT FOUND OR q.status = 'draft' THEN RETURN NULL; END IF;
  v_status := CASE WHEN q.status IN ('sent', 'change_requested') AND q.valid_until IS NOT NULL AND q.valid_until < current_date
                   THEN 'expired' ELSE q.status END;
  SELECT r.enabled, r.tax_type, r.rate_pct INTO v_enabled, v_type, v_rate_pct FROM public.tenant_tax_rules(q.tenant_id) r;
  v_rate := CASE WHEN v_enabled AND v_type <> 'exempt' THEN v_rate_pct / 100 ELSE 0 END;
  FOR v_key IN
    SELECT DISTINCT option_key FROM public.quote_lines WHERE quote_id = q.id AND option_key IS NOT NULL ORDER BY option_key
  LOOP
    v_doc := public.app_tax_document((
      SELECT coalesce(jsonb_agg(jsonb_build_object('price', round(price * (1 - discount_percent / 100), 2), 'quantity', quantity, 'taxType', v_type) ORDER BY sort), '[]'::jsonb)
        FROM public.quote_lines WHERE quote_id = q.id AND (option_key IS NULL OR option_key = v_key)), v_rate, 'fixed', 0, 100);
    v_options := v_options || jsonb_build_object('key', v_key, 'total', (v_doc->>'total')::numeric, 'tax', (v_doc->>'tax')::numeric);
  END LOOP;
  IF jsonb_array_length(v_options) = 0 THEN
    v_doc := public.app_tax_document((
      SELECT coalesce(jsonb_agg(jsonb_build_object('price', round(price * (1 - discount_percent / 100), 2), 'quantity', quantity, 'taxType', v_type) ORDER BY sort), '[]'::jsonb)
        FROM public.quote_lines WHERE quote_id = q.id), v_rate, 'fixed', 0, 100);
    v_options := jsonb_build_array(jsonb_build_object('key', NULL, 'total', (v_doc->>'total')::numeric, 'tax', (v_doc->>'tax')::numeric));
  END IF;
  RETURN jsonb_build_object(
    'shop', (SELECT jsonb_build_object('name', t.name, 'logo_url', t.logo_url, 'phone', t.phone) FROM public.tenants t WHERE t.id = q.tenant_id),
    'quote', jsonb_build_object('number', q.quote_number, 'status', v_status, 'valid_until', q.valid_until, 'deposit_percent', q.deposit_percent,
                                'customer_name', q.customer_name, 'notes', q.notes, 'chosen_option', q.chosen_option,
                                'responded_name', q.responded_name, 'responded_at', q.responded_at, 'created_at', q.created_at,
                                'tax_enabled', v_rate > 0, 'tax_type', v_type),
    'lines', (SELECT coalesce(jsonb_agg(jsonb_build_object('option_key', option_key, 'kind', kind, 'name', name, 'quantity', quantity,
                                                           'price', round(price * (1 - discount_percent / 100), 2), 'list_price', price, 'discount_percent', discount_percent, 'fabric', fabric) ORDER BY sort), '[]'::jsonb)
                FROM public.quote_lines WHERE quote_id = q.id),
    'options', v_options);
END $function$;


CREATE OR REPLACE FUNCTION public.convert_quote_to_order(p_quote_id uuid, p_operation_id uuid, p_paid numeric)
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
                       'payment_method', 'cash', 'notes', 'من عرض السعر رقم ' || q.quote_number,
                       'history_note', 'من عرض السعر رقم ' || q.quote_number),
    v_items);
  UPDATE public.quotes SET status = 'converted', order_id = p_operation_id, updated_at = now() WHERE id = q.id;
  RETURN v_result;
END $function$;

