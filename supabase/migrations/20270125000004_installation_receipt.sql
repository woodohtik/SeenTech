-- seen-open-verticals-task.md, wave 2 (item 7): installation and the
-- signed delivery receipt.
--
--   * Furniture's «تركيب» stage after «جاهز للتسليم» (phase ready, legacy
--     ready): optional -- an order can go from ready straight to delivered.
--     «تم التسليم» and «ملغي» move one place down.
--   * orders.delivery_signature / delivery_signed_by / delivery_signed_at:
--     the customer signs on the device; the signature is a JPEG in the
--     order's own photos folder (order-images, as uploadOrderImage puts it).
--     record_delivery_receipt saves it -- this order's folder only, a name
--     required -- with orders.update_status or orders.edit, and notes it in
--     the order's history.
--
-- Test: supabase/tests/installation_receipt_test.sql
-- Rollback: supabase/rollbacks/20270125_installation_receipt.down.sql

UPDATE public.vertical_workflow_stages SET sort = 10 WHERE vertical_key = 'furniture' AND stage_key = 'cancelled';
UPDATE public.vertical_workflow_stages SET sort = 9 WHERE vertical_key = 'furniture' AND stage_key = 'delivered';
INSERT INTO public.vertical_workflow_stages (vertical_key, stage_key, label_ar, label_en, label_ur, sort, is_terminal, phase, legacy_status, consumes_materials)
VALUES ('furniture', 'installation', 'تركيب', 'Installation', 'تنصیب', 8, false, 'ready', 'ready', false)
ON CONFLICT (vertical_key, stage_key) DO UPDATE
  SET label_ar = EXCLUDED.label_ar, label_en = EXCLUDED.label_en, label_ur = EXCLUDED.label_ur, sort = EXCLUDED.sort,
      phase = EXCLUDED.phase, legacy_status = EXCLUDED.legacy_status;

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_signature text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_signed_by text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_signed_at timestamptz;

CREATE OR REPLACE FUNCTION public.record_delivery_receipt(p_order_id uuid, p_signature text, p_signed_by text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_status order_status;
  v_name   text := btrim(COALESCE(p_signed_by, ''));
  v_staff  uuid := public.app_current_staff_id();
BEGIN
  IF v_tenant IS NULL OR NOT (public.app_has_permission('orders.update_status') OR public.app_has_permission('orders.edit')) THEN
    RAISE EXCEPTION 'لا تملك صلاحية تسليم الطلب' USING ERRCODE = '42501';
  END IF;
  SELECT status INTO v_status FROM public.orders WHERE id = p_order_id AND tenant_id = v_tenant FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_signature IS NULL OR NOT starts_with(p_signature, v_tenant::text || '/' || p_order_id::text || '/') THEN
    RAISE EXCEPTION 'التوقيع ليس من هذا الطلب' USING ERRCODE = '22023';
  END IF;
  IF length(v_name) < 2 OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'اسم المستلم مطلوب' USING ERRCODE = '22023';
  END IF;
  UPDATE public.orders
     SET delivery_signature = p_signature, delivery_signed_by = v_name, delivery_signed_at = now(), updated_at = now()
   WHERE id = p_order_id;
  INSERT INTO public.order_history (tenant_id, order_id, status, notes, updated_by_staff, updated_by_name)
  VALUES (v_tenant, p_order_id, v_status, 'سند تسليم موقّع من ' || v_name, v_staff,
          COALESCE((SELECT name FROM public.staff WHERE id = v_staff), 'Staff'));
  RETURN jsonb_build_object('order_id', p_order_id, 'signed_by', v_name);
END $$;
REVOKE ALL ON FUNCTION public.record_delivery_receipt(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_delivery_receipt(uuid, text, text) TO authenticated;
