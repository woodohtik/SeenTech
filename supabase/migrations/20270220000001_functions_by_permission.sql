-- seen-permissions-audit-2026-12-10-task.md, phase 2 (Q4): four functions,
-- each from its latest definition in supabase/schema/functions/.
--
-- create_purchase_order     checked the shop only: a tailor made purchase
--                           orders. Now suppliers.manage, as
--                           confirm_purchase_order.
-- record_uom_conversion     a fixed list of roles: a custom role with the
--                           stock permission was refused. Now inventory.edit
--                           (the owner and the super admin still pass:
--                           app_has_permission says yes to both).
-- override_design_approval  orders.edit AND a list (owner/admin/manager). Now
--                           orders.edit alone: the branch manager and a custom
--                           role holding it may override. Lines removed: the
--                           role list (Q4 drops it; no new key).
-- mark_setup                open to every signed-in user for any shop. Now
--                           the caller's own shop. It stays open to
--                           authenticated: the browser calls it
--                           (src/services/activationService.ts, from
--                           Onboarding.tsx), not the server.
--
-- Checked by supabase/staging-checks/permissions_audit_2026_12_10_test.sql.

CREATE OR REPLACE FUNCTION public.create_purchase_order(p_operation_id uuid, p_header jsonb, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant    uuid;
  v_staff     uuid;
  v_po_id     uuid := p_operation_id;
  v_op_key    text;
  v_existing  jsonb;
  v_item      jsonb;
  v_total     numeric := 0;
  v_prefix    text;
  v_number    text;
BEGIN
  IF p_operation_id IS NULL THEN
    RAISE EXCEPTION 'operation_id مطلوب لمنع تكرار إنشاء السند' USING ERRCODE = '22023';
  END IF;

  v_tenant := public.app_current_tenant_id();
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  -- A purchase order is the supplier's: the same key as confirm_purchase_order.
  IF NOT coalesce(public.app_has_permission('suppliers.manage'), false) THEN
    RAISE EXCEPTION 'لا تملك صلاحية اعتماد سندات الشراء' USING ERRCODE = '42501';
  END IF;

  v_op_key := 'create_po:' || p_operation_id::text;

  SELECT result INTO v_existing
    FROM public.stock_operations
   WHERE operation_id = v_op_key AND tenant_id = v_tenant;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'لا يمكن إنشاء سند شراء بلا عناصر' USING ERRCODE = '22023';
  END IF;

  v_staff := public.app_current_staff_id();

  SELECT COALESCE(SUM((i->>'total')::numeric), 0) INTO v_total
    FROM jsonb_array_elements(p_items) i;

  -- The shop's own sequence (seen-merchant-trial-test-2026-11-26.md, phase 3
  -- item 5): PO-0001, PO-0002 ...; a purchase return (RET-) counts on its own.
  -- The number the browser sends is only read for which of the two it is.
  v_prefix := CASE WHEN upper(COALESCE(p_header->>'po_number', '')) LIKE 'RET%' THEN 'RET' ELSE 'PO' END;
  v_number := v_prefix || '-' || lpad(public.next_document_number(v_tenant, 'purchase_order:' || v_prefix)::text, 4, '0');

  INSERT INTO public.purchase_orders (
    id, tenant_id, branch_id, supplier_id, po_number, total_amount,
    paid_amount, status, order_date, notes, created_by, created_at, updated_at
  ) VALUES (
    v_po_id, v_tenant,
    NULLIF(p_header->>'branch_id', '')::uuid,
    (p_header->>'supplier_id')::uuid,
    v_number,
    v_total, 0, 'draft', now(),
    p_header->>'notes', v_staff, now(), now()
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    INSERT INTO public.purchase_order_items (
      tenant_id, purchase_order_id, item_id, variant_id, name, quantity, unit,
      conversion_rate, base_quantity, price_per_unit, total, update_item_cost
    ) VALUES (
      v_tenant, v_po_id,
      NULLIF(v_item->>'item_id', '')::uuid,
      NULLIF(v_item->>'variant_id', '')::uuid,
      v_item->>'name',
      (v_item->>'quantity')::numeric,
      (v_item->>'unit')::inventory_unit,
      (v_item->>'conversion_rate')::numeric,
      (v_item->>'base_quantity')::numeric,
      (v_item->>'price_per_unit')::numeric,
      (v_item->>'total')::numeric,
      COALESCE((v_item->>'update_item_cost')::boolean, false)
    );
  END LOOP;

  INSERT INTO public.stock_operations (operation_id, tenant_id, kind, result)
  VALUES (v_op_key, v_tenant, 'create_purchase_order',
          jsonb_build_object('purchase_order_id', v_po_id, 'total_amount', v_total, 'po_number', v_number));

  RETURN jsonb_build_object('purchase_order_id', v_po_id, 'total_amount', v_total, 'po_number', v_number, 'replayed', false);
END $function$;

CREATE OR REPLACE FUNCTION public.record_uom_conversion(p_operation_id text, p_branch_id uuid, p_item_id uuid, p_direction text, p_qty numeric, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant    uuid;
  v_staff     uuid;
  v_staffname text;
  v_rate      numeric;
  v_large     text;
  v_base      text;
  v_stock     numeric;
  v_required  numeric;
  v_result    numeric;
  v_existing  jsonb;
BEGIN
  IF p_operation_id IS NULL OR btrim(p_operation_id) = '' THEN
    RAISE EXCEPTION 'operation_id مطلوب' USING ERRCODE = '22023';
  END IF;
  IF p_direction NOT IN ('unroll', 'bundle') THEN
    RAISE EXCEPTION 'اتجاه التحويل غير صالح' USING ERRCODE = '22023';
  END IF;
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'الكمية غير صالحة' USING ERRCODE = '22023';
  END IF;

  v_tenant := public.app_current_tenant_id();
  IF v_tenant IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;

  -- The key, not a list of roles: a custom role with inventory.edit converts too.
  IF NOT coalesce(public.app_has_permission('inventory.edit'), false) THEN
    RAISE EXCEPTION 'ليس لديك صلاحية تنفيذ عمليات تحويل الوحدات' USING ERRCODE = '42501';
  END IF;

  SELECT result INTO v_existing
    FROM public.stock_operations
   WHERE operation_id = p_operation_id AND tenant_id = v_tenant;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  SELECT COALESCE(conversion_rate, 0), unit::text, COALESCE(base_unit::text, 'meter')
    INTO v_rate, v_large, v_base
    FROM public.inventory_items
   WHERE id = p_item_id AND tenant_id = v_tenant;

  IF v_rate IS NULL THEN
    RAISE EXCEPTION 'الصنف غير موجود' USING ERRCODE = '23503';
  END IF;
  IF v_rate <= 0 THEN
    RAISE EXCEPTION 'معامل التحويل لهذا الصنف غير مضبوط — اضبطه من إعدادات الوحدات أولاً'
      USING ERRCODE = '22023';
  END IF;

  SELECT quantity INTO v_stock
    FROM public.branch_inventory
   WHERE tenant_id = v_tenant AND branch_id = p_branch_id
     AND item_id = p_item_id AND variant_id IS NULL
   FOR UPDATE;
  v_stock := COALESCE(v_stock, 0);

  IF p_direction = 'unroll' THEN
    v_required := round(p_qty * v_rate, 4);
    v_result   := v_required;
  ELSE
    v_required := round(p_qty, 4);
    v_result   := round(p_qty / v_rate, 4);
  END IF;

  IF v_required > v_stock THEN
    RAISE EXCEPTION 'الكمية المطلوبة للتحويل غير متوفرة (المتاح % ، المطلوب %)',
      v_stock, v_required USING ERRCODE = '23514';
  END IF;

  v_staff := public.app_current_staff_id();
  SELECT name INTO v_staffname FROM public.staff WHERE id = v_staff;

  INSERT INTO public.uom_conversion_logs (
    tenant_id, branch_id, item_id, staff_id, staff_name,
    from_unit, to_unit, converted_qty, resulting_qty, conversion_rate, notes
  ) VALUES (
    v_tenant::text, p_branch_id::text, p_item_id::text,
    COALESCE(v_staff::text, ''), COALESCE(v_staffname, ''),
    CASE WHEN p_direction = 'unroll' THEN v_large ELSE v_base END,
    CASE WHEN p_direction = 'unroll' THEN v_base  ELSE v_large END,
    round(p_qty, 4), v_result, v_rate, p_notes
  );

  INSERT INTO public.stock_ledger (
    tenant_id, branch_id, item_id, type,
    previous_quantity, new_quantity, change,
    reference_type, staff_id, staff_name
  ) VALUES (
    v_tenant, p_branch_id, p_item_id, 'adjustment',
    v_stock, v_stock, 0,
    'uom_conversion:' || p_direction, v_staff, v_staffname
  );

  INSERT INTO public.stock_operations (operation_id, tenant_id, kind, result)
  VALUES (p_operation_id, v_tenant, 'uom_conversion',
          jsonb_build_object('direction', p_direction, 'consumed_base', v_required,
                             'resulting', v_result, 'rate', v_rate, 'stock', v_stock));

  RETURN jsonb_build_object(
    'direction', p_direction, 'consumed_base', v_required,
    'resulting', v_result, 'rate', v_rate, 'stock', v_stock, 'replayed', false
  );
END $function$;

CREATE OR REPLACE FUNCTION public.override_design_approval(p_order_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_staff uuid := public.app_current_staff_id();
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_status order_status;
BEGIN
  -- orders.edit alone (Q4): the branch manager and a custom role holding it too.
  IF v_tenant IS NULL OR NOT coalesce(public.app_has_permission('orders.edit'), false) THEN
    RAISE EXCEPTION 'لا تملك صلاحية تجاوز اعتماد التصميم' USING ERRCODE = '42501';
  END IF;
  IF length(v_reason) < 3 OR length(v_reason) > 300 THEN
    RAISE EXCEPTION 'اكتب سبب التجاوز' USING ERRCODE = '22023';
  END IF;
  SELECT status INTO v_status FROM public.orders WHERE id = p_order_id AND tenant_id = v_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  UPDATE public.orders SET design_override_by = v_staff, design_override_at = now(), design_override_reason = v_reason, updated_at = now()
   WHERE id = p_order_id;
  INSERT INTO public.order_history (tenant_id, order_id, status, notes, updated_by_staff, updated_by_name)
  VALUES (v_tenant, p_order_id, v_status, 'تجاوز اعتماد التصميم: ' || v_reason, v_staff,
          COALESCE((SELECT name FROM public.staff WHERE id = v_staff), 'Staff'));
  RETURN jsonb_build_object('order_id', p_order_id, 'overridden', true);
END $function$;

CREATE OR REPLACE FUNCTION public.mark_setup(p_tenant uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- From the browser (Onboarding.tsx): the caller's own shop only.
  IF public.app_is_client_call() AND p_tenant IS DISTINCT FROM public.app_current_tenant_id() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO tenant_activation (tenant_id, setup_at)
  VALUES (p_tenant, NOW())
  ON CONFLICT (tenant_id) DO UPDATE
    SET setup_at = COALESCE(tenant_activation.setup_at, EXCLUDED.setup_at);
END;
$function$;
