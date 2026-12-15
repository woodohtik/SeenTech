-- seen-split-payment-task.md, phase 1: a payment in parts -- part cash, part network -- in one step.
--
-- record_order_payment_split takes each part through record_order_payment, which is not touched:
-- the permission (also checked first here), the open shift, a cancelled order and what is left are checked in that one place.
-- Each part is its own payments row (so close_shift counts cash as cash and network as network),
-- under an id made from this operation's id and the part's number (as create_tailoring_order makes
-- the deposit's). All the parts or none: a part refused undoes the ones before it. The same
-- operation twice answers with the first result and takes nothing again. The delivery with the last
-- riyal (p_complete_status) goes with the last part only. Each part's note comes from the screen.
--
-- create_tailoring_order (from its snapshot in supabase/schema/functions/) takes an optional
-- p_order->'payment_parts': with a deposit, the parts must add up to paid_amount (to the halala),
-- the order's payment_method is the larger part's (equal: cash), and the deposit goes through
-- record_order_payment_split. Without the key, exactly as before (an order saved offline before
-- this update syncs as it was). Without an open shift, deposit_skipped as before.
--
-- No table and no column. The founder applies this on production before the merge.

CREATE OR REPLACE FUNCTION public.record_order_payment_split(
  p_operation_id uuid, p_order_id uuid, p_parts jsonb,
  p_shift_id uuid DEFAULT NULL::uuid,
  p_complete_status text DEFAULT NULL::text, p_complete_status_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant    uuid;
  v_op_key    text;
  v_existing  jsonb;
  v_n         int;
  v_i         int;
  v_part      jsonb;
  v_method    text;
  v_amount    numeric;
  v_methods   text[] := '{}';
  v_amounts   numeric[] := '{}';
  v_sum       numeric := 0;
  v_total     numeric;
  v_paid      numeric;
  v_remaining numeric;
  v_last      jsonb;
  v_result    jsonb;
BEGIN
  IF p_operation_id IS NULL THEN
    RAISE EXCEPTION 'operation_id مطلوب لمنع تكرار الدفعة' USING ERRCODE = '22023';
  END IF;

  v_tenant := public.app_current_tenant_id();
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  -- The same check as record_order_payment's, first, so no one without it reads a stored result.
  IF NOT public.app_has_permission('payments.collect') THEN
    RAISE EXCEPTION 'لا تملك صلاحية استلام دفعة' USING ERRCODE = '42501';
  END IF;

  v_op_key := 'record_order_payment_split:' || p_operation_id::text;
  SELECT result INTO v_existing FROM public.stock_operations
   WHERE operation_id = v_op_key AND tenant_id = v_tenant;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  -- From one part to three, each above zero, each a different way, of cash, network or bank transfer.
  IF p_parts IS NULL OR jsonb_typeof(p_parts) <> 'array' THEN
    RAISE EXCEPTION 'أجزاء الدفعة مطلوبة' USING ERRCODE = '22023';
  END IF;
  v_n := jsonb_array_length(p_parts);
  IF v_n < 1 OR v_n > 3 THEN
    RAISE EXCEPTION 'الدفعة من جزء إلى ثلاثة أجزاء' USING ERRCODE = '22023';
  END IF;
  FOR v_i IN 1..v_n LOOP
    v_part := p_parts -> (v_i - 1);
    v_method := v_part ->> 'method';
    IF jsonb_typeof(v_part) <> 'object' OR v_method IS NULL OR v_method NOT IN ('cash', 'network', 'bank_transfer') THEN
      RAISE EXCEPTION 'طريقة الدفع في الجزء % غير معروفة', v_i USING ERRCODE = '22023';
    END IF;
    IF v_method = ANY (v_methods) THEN
      RAISE EXCEPTION 'كل جزء من الدفعة بطريقة مختلفة' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(v_part -> 'amount') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'مبلغ الجزء % غير صحيح', v_i USING ERRCODE = '22023';
    END IF;
    v_amount := round((v_part ->> 'amount')::numeric, 2);
    IF v_amount <= 0 THEN
      RAISE EXCEPTION 'قيمة كل جزء يجب أن تكون أكبر من صفر' USING ERRCODE = '22023';
    END IF;
    v_methods := v_methods || v_method;
    v_amounts := v_amounts || v_amount;
    v_sum := v_sum + v_amount;
  END LOOP;

  -- The sum may not pass what is left (each part is checked again in record_order_payment).
  SELECT total_amount, paid_amount INTO v_total, v_paid
    FROM public.orders
   WHERE id = p_order_id AND tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  v_remaining := round(v_total - v_paid, 2);
  IF v_sum > v_remaining THEN
    RAISE EXCEPTION 'المبلغ أكبر من المتبقي على الطلب (المتبقي %)', v_remaining USING ERRCODE = '23514';
  END IF;

  FOR v_i IN 1..v_n LOOP
    v_last := public.record_order_payment(
      md5(p_operation_id::text || ':' || v_i::text)::uuid,
      p_order_id, v_amounts[v_i], v_methods[v_i]::payment_method, p_shift_id,
      NULLIF(p_parts -> (v_i - 1) ->> 'note', ''),
      CASE WHEN v_i = v_n THEN p_complete_status END,
      CASE WHEN v_i = v_n THEN p_complete_status_key END
    );
  END LOOP;

  v_result := jsonb_build_object(
    'order_id', p_order_id, 'paid_amount', v_last -> 'paid_amount', 'remaining_amount', v_last -> 'remaining_amount',
    'completed', v_last -> 'completed', 'parts', v_n
  );
  INSERT INTO public.stock_operations (operation_id, tenant_id, kind, result)
  VALUES (v_op_key, v_tenant, 'record_order_payment_split', v_result);

  RETURN v_result || jsonb_build_object('replayed', false);
END $function$;

REVOKE ALL ON FUNCTION public.record_order_payment_split(uuid, uuid, jsonb, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_order_payment_split(uuid, uuid, jsonb, uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_tailoring_order(p_operation_id uuid, p_order jsonb, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant          uuid;
  v_staff           uuid;
  v_staff_name      text;
  v_branch          uuid;
  v_op_key          text;
  v_existing        jsonb;

  v_customer_id     uuid;
  v_customer_name   text;
  v_measurements    jsonb;
  v_tailor          uuid;

  v_status          order_status;
  v_status_key      text;
  v_method          payment_method;

  v_item            jsonb;
  v_qty             numeric;
  v_price           numeric;
  v_fabric_id       uuid;
  v_consumed        numeric;
  v_items_total     numeric := 0;
  v_discount        numeric;
  v_taxable         numeric;

  v_tax_enabled     boolean;
  v_tax_type        text;
  v_rate_pct        numeric;
  v_rate            numeric;
  v_tax_amount      numeric := 0;
  v_total           numeric;
  v_tax_rate_stored numeric := 0;
  v_doc             jsonb;
  -- seen-promotional-offers-task.md, phase 4: the offers.
  v_wholesale       boolean := false;
  v_offers          jsonb;
  v_offres          jsonb;
  v_removed_note    text;
  v_idx             int := 0;

  v_paid            numeric;
  -- seen-split-payment-task.md: a deposit in parts.
  v_parts           jsonb;
  v_parts_sum       numeric := 0;
  v_main_method     text;
  v_shift           uuid;
  v_deposit_skipped boolean := false;
  v_order_number    bigint;
  v_order           jsonb;
  v_result          jsonb;
BEGIN
  IF p_operation_id IS NULL THEN
    RAISE EXCEPTION 'operation_id مطلوب لمنع تكرار الطلب' USING ERRCODE = '22023';
  END IF;

  v_tenant := public.app_current_tenant_id();
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_op_key := 'create_tailoring_order:' || p_operation_id::text;
  -- Two copies of the same save (a double click, or an offline replay racing
  -- the original) wait here in turn, so the second one finds the first one's
  -- recorded result below instead of failing on the order's primary key.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_op_key, 0));
  SELECT result INTO v_existing FROM public.stock_operations
   WHERE operation_id = v_op_key AND tenant_id = v_tenant;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  IF NOT public.app_has_permission('orders.create') THEN
    RAISE EXCEPTION 'لا تملك صلاحية إنشاء الطلبات' USING ERRCODE = '42501';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'الطلب بلا أصناف' USING ERRCODE = '22023';
  END IF;

  v_staff := public.app_actor_staff_id();
  SELECT name, branch_id INTO v_staff_name, v_branch
    FROM public.staff WHERE id = v_staff AND tenant_id = v_tenant;

  -- Customer: must be this shop's; the name and the measurement snapshot come
  -- from the row, not from the browser.
  v_customer_id := NULLIF(p_order->>'customer_id', '')::uuid;
  IF v_customer_id IS NULL THEN
    RAISE EXCEPTION 'العميل مطلوب' USING ERRCODE = '22023';
  END IF;
  SELECT name, COALESCE(measurements, '{}'::jsonb), price_level IS NOT DISTINCT FROM 'wholesale'
    INTO v_customer_name, v_measurements, v_wholesale
    FROM public.customers WHERE id = v_customer_id AND tenant_id = v_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_tailor := NULLIF(p_order->>'assigned_tailor_id', '')::uuid;
  IF v_tailor IS NOT NULL THEN
    PERFORM 1 FROM public.staff WHERE id = v_tailor AND tenant_id = v_tenant;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- A new order always starts at the first stage. The stage is not taken
  -- from the browser: accepting it let a caller create an order already
  -- "delivered" with nothing paid, past the rule that an order with a balance
  -- cannot be delivered. Every later stage goes through update_order_status.
  v_status := 'measurements_taken'::order_status;
  -- status_key is the activity's own name for its first stage (free text for
  -- activities other than men's tailoring). It may not borrow the name of a
  -- later fixed stage.
  v_status_key := COALESCE(NULLIF(left(p_order->>'status_key', 80), ''), 'measurements_taken');
  IF v_status_key IN ('cutting', 'sewing', 'embroidery', 'ironing_packaging', 'ready',
                      'partial_delivered', 'delivered', 'cancelled') THEN
    RAISE EXCEPTION 'الطلب الجديد يبدأ من أول مرحلة' USING ERRCODE = '22023';
  END IF;
  v_method := COALESCE(NULLIF(p_order->>'payment_method', ''), 'cash')::payment_method;

  -- Lines: whole pieces at a piece price. Validated before anything is written.
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := NULLIF(v_item->>'quantity', '')::numeric;
    v_price := COALESCE(NULLIF(v_item->>'price', '')::numeric, 0);
    IF v_qty IS NULL OR v_qty < 1 OR v_qty <> trunc(v_qty) THEN
      RAISE EXCEPTION 'الكمية يجب أن تكون عدد قطع صحيحاً' USING ERRCODE = '22023';
    END IF;
    -- The piece price is whatever the shop agrees with the customer: a
    -- tailored garment has no catalogue price to check it against. That is
    -- deliberate. What needs action.discount is the discount field below.
    IF v_price < 0 THEN
      RAISE EXCEPTION 'سعر القطعة غير صالح' USING ERRCODE = '22023';
    END IF;
    IF NULLIF(v_item->>'service_id', '') IS NOT NULL THEN
      -- A service line (wave 1): one of the shop's own services, checked before anything is written.
      PERFORM 1 FROM public.inventory_items
       WHERE id = (v_item->>'service_id')::uuid AND tenant_id = v_tenant AND is_service;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
      END IF;
    ELSIF COALESCE(NULLIF(v_item->>'garment_type', ''), '') = '' THEN
      RAISE EXCEPTION 'نوع القطعة مطلوب' USING ERRCODE = '22023';
    END IF;
    -- S-27: the same ceiling the review window applies: 15 m a piece.
    IF COALESCE(NULLIF(v_item->>'consumed_meters', '')::numeric, 0) < 0
       OR COALESCE(NULLIF(v_item->>'consumed_meters', '')::numeric, 0) > 15 * v_qty THEN
      RAISE EXCEPTION 'كمية القماش غير صالحة' USING ERRCODE = '22023';
    END IF;
    v_fabric_id := NULLIF(v_item->>'fabric_id', '')::uuid;
    IF v_fabric_id IS NOT NULL THEN
      PERFORM 1 FROM public.inventory_items WHERE id = v_fabric_id AND tenant_id = v_tenant;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
      END IF;
    END IF;
    v_items_total := v_items_total + v_price * v_qty;
  END LOOP;

  v_discount := GREATEST(COALESCE(NULLIF(p_order->>'discount_amount', '')::numeric, 0), 0);
  IF v_discount > 0 AND NOT public.app_has_permission('action.discount') THEN
    RAISE EXCEPTION 'لا تملك صلاحية منح خصم' USING ERRCODE = '42501';
  END IF;
  -- Tailoring tax: the shop's rules from public.tenant_tax_rules (one source
  -- with the browser's resolveTailoringTax), now through the one tax engine
  -- (seen-readiness-fixes-task.md P1.1): every line takes the shop's tailoring
  -- tax type, the discount comes off what the customer pays and is capped by
  -- the role's maximum discount (MONEY-09), and the order = the sum of its lines.
  SELECT r.enabled, r.tax_type, r.rate_pct INTO v_tax_enabled, v_tax_type, v_rate_pct
    FROM public.tenant_tax_rules(v_tenant) r;
  v_rate := CASE WHEN v_tax_enabled AND v_tax_type <> 'exempt' THEN v_rate_pct / 100 ELSE 0 END;
  -- seen-promotional-offers-task.md, phase 4: the shop's offers in force now, in
  -- this branch, less the ones removed (question 5); none on an order made from
  -- a quote (question 7) or for a wholesale customer (question 6). Worked out
  -- here, never taken from the browser.
  IF COALESCE((p_order->>'no_offers')::boolean, false) THEN
    v_offers := '[]'::jsonb;
  ELSE
    v_offers := public.app_offers_pick(public.app_active_offers(now(), v_branch), p_order->'excluded_offers');
    v_removed_note := public.app_offers_removed_note(public.app_active_offers(now(), v_branch), p_order->'excluded_offers');
  END IF;
  v_offres := public.app_offers_apply(v_offers,
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
              'kind', CASE WHEN NULLIF(x->>'service_id', '') IS NOT NULL THEN 'service' ELSE 'tailoring' END,
              'price', COALESCE(NULLIF(x->>'price', '')::numeric, 0),
              'quantity', COALESCE(NULLIF(x->>'quantity', '')::numeric, 0),
              'garmentType', x->>'garment_type', 'itemId', NULLIF(x->>'service_id', ''),
              'wholesale', v_wholesale) ORDER BY o), '[]'::jsonb)
       FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(x, o)));

  v_doc := public.app_tax_document(
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
              'price', COALESCE(NULLIF(x->>'price', '')::numeric, 0),
              'quantity', COALESCE(NULLIF(x->>'quantity', '')::numeric, 0),
              'taxType', v_tax_type,
              'offerDiscount', v_offres->'lineDiscounts'->((o - 1)::int)) ORDER BY o), '[]'::jsonb)
       FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(x, o)),
    v_rate, 'fixed', v_discount, public.app_max_discount_percent());
  v_total := (v_doc->>'total')::numeric;
  v_tax_amount := (v_doc->>'tax')::numeric;
  v_discount := (v_doc->>'discountGross')::numeric;
  v_taxable := (v_doc->>'subtotal')::numeric;
  -- The rate as a fraction, like every other order (P1.2).
  v_tax_rate_stored := v_rate;

  v_paid := GREATEST(COALESCE(NULLIF(p_order->>'paid_amount', '')::numeric, 0), 0);
  IF v_paid > v_total THEN
    RAISE EXCEPTION 'المبلغ المدفوع (%) أكبر من إجمالي الطلب (%)', v_paid, v_total USING ERRCODE = '22023';
  END IF;

  -- seen-split-payment-task.md: a deposit in parts (cash and network). They add up to what is paid,
  -- to the halala, and the order's payment method is the larger part's (equal: cash). Each part is
  -- checked again by record_order_payment_split.
  IF jsonb_typeof(p_order->'payment_parts') = 'array' AND v_paid > 0 THEN
    v_parts := p_order->'payment_parts';
    SELECT COALESCE(sum(CASE WHEN jsonb_typeof(p->'amount') = 'number' THEN (p->>'amount')::numeric END), 0)
      INTO v_parts_sum FROM jsonb_array_elements(v_parts) p;
    IF abs(round(v_parts_sum, 2) - round(v_paid, 2)) >= 0.005 THEN
      RAISE EXCEPTION 'مجموع أجزاء الدفعة (%) لا يساوي المدفوع (%)', v_parts_sum, v_paid USING ERRCODE = '22023';
    END IF;
    SELECT p->>'method' INTO v_main_method FROM jsonb_array_elements(v_parts) p
     ORDER BY (p->>'amount')::numeric DESC, (p->>'method' = 'cash') DESC LIMIT 1;
    IF v_main_method IS NULL OR v_main_method NOT IN ('cash', 'network', 'bank_transfer') THEN
      RAISE EXCEPTION 'طريقة الدفع في أجزاء الدفعة غير معروفة' USING ERRCODE = '22023';
    END IF;
    v_method := v_main_method::payment_method;
  END IF;

  -- The order number only. allocate_tenant_sale_numbers would also consume an
  -- invoice number, and this order has no invoice yet.
  INSERT INTO public.tenant_order_counters (tenant_id) VALUES (v_tenant)
  ON CONFLICT (tenant_id) DO NOTHING;
  UPDATE public.tenant_order_counters t
     SET next_order_number = t.next_order_number + 1
   WHERE t.tenant_id = v_tenant
  RETURNING t.next_order_number - 1 INTO v_order_number;

  -- paid_amount starts at 0: the deposit, if any, goes through
  -- record_order_payment below so there is one payment rule in the system.
  INSERT INTO public.orders (
    id, tenant_id, branch_id, customer_id, customer_name, order_number,
    status, status_key, payment_method, total_amount, paid_amount,
    tax_rate, tax_amount, discount_amount, order_date, delivery_date,
    qr_code, images, notes, created_by, is_test, assigned_tailor_id, kind,
    occasion_date, is_urgent, offer_discount_amount, applied_offers
  ) VALUES (
    p_operation_id, v_tenant, v_branch, v_customer_id, v_customer_name, v_order_number,
    v_status, v_status_key, v_method, v_total, 0,
    v_tax_rate_stored, v_tax_amount, v_discount, now(),
    COALESCE(NULLIF(p_order->>'delivery_date', '')::timestamptz, now()),
    'tailor-order-' || p_operation_id::text,
    CASE WHEN jsonb_typeof(p_order->'images') = 'array' THEN p_order->'images' ELSE '[]'::jsonb END,
    NULLIF(p_order->>'notes', ''), v_staff,
    COALESCE((p_order->>'is_test')::boolean, false), v_tailor, 'tailoring',
    -- seen-open-verticals-task.md, wave 1: the occasion and the urgent mark.
    NULLIF(p_order->>'occasion_date', '')::date, COALESCE((p_order->>'is_urgent')::boolean, false),
    COALESCE((v_doc->>'offerDiscountGross')::numeric, 0), public.app_offers_snapshot(v_offers, v_offres)
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_idx := v_idx + 1;
    -- A service line (seen-open-verticals-task.md, wave 1): one of the shop's
    -- own services, saved like the POS's product lines -- its item, its name,
    -- no workshop stage, no measurements, no fabric.
    IF NULLIF(v_item->>'service_id', '') IS NOT NULL THEN
      INSERT INTO public.order_items (
        tenant_id, order_id, type, item_id, name, quantity, price, consumed_meters,
        tax_type, line_net, line_tax, line_discount, offer_discount, offer_id
      )
      SELECT v_tenant, p_operation_id, 'ready_made', i.id, i.name,
             (v_item->>'quantity')::numeric, COALESCE(NULLIF(v_item->>'price', '')::numeric, 0), 0,
             v_doc->'lines'->(v_idx - 1)->>'taxType',
             (v_doc->'lines'->(v_idx - 1)->>'netAfter')::numeric,
             (v_doc->'lines'->(v_idx - 1)->>'taxAfter')::numeric,
             (v_doc->'lines'->(v_idx - 1)->>'discount')::numeric,
             COALESCE((v_offres->'lineDiscounts'->>(v_idx - 1))::numeric, 0),
             NULLIF(v_offres->'lineOfferIds'->>(v_idx - 1), '')::uuid
        FROM public.inventory_items i
       WHERE i.id = (v_item->>'service_id')::uuid AND i.tenant_id = v_tenant AND i.is_service;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
      END IF;
      CONTINUE;
    END IF;
    v_fabric_id := NULLIF(v_item->>'fabric_id', '')::uuid;
    -- Only cloth from stock carries a figure to deduct at cutting.
    v_consumed := CASE WHEN v_fabric_id IS NULL THEN 0
                       ELSE COALESCE(NULLIF(v_item->>'consumed_meters', '')::numeric, 0) END;
    INSERT INTO public.order_items (
      tenant_id, order_id, type, name, garment_type, fabric, fabric_id,
      quantity, price, consumed_meters, status, status_key,
      collar_type, cuff_type, pocket_type, chest_style, shoulder_style, cutting_type,
      collar_padding, closure_type, closure_visibility,
      additions, embroidery, attributes, measurements,
      tax_type, line_net, line_tax, line_discount, offer_discount, offer_id
    ) VALUES (
      v_tenant, p_operation_id, 'custom', v_item->>'garment_type', v_item->>'garment_type',
      NULLIF(v_item->>'fabric', ''), v_fabric_id,
      (v_item->>'quantity')::numeric, COALESCE(NULLIF(v_item->>'price', '')::numeric, 0),
      v_consumed, v_status, v_status_key,
      NULLIF(v_item->>'collar_type', ''), NULLIF(v_item->>'cuff_type', ''),
      NULLIF(v_item->>'pocket_type', ''), NULLIF(v_item->>'chest_style', ''),
      NULLIF(v_item->>'shoulder_style', ''), NULLIF(v_item->>'cutting_type', ''),
      NULLIF(v_item->>'collar_padding', '')::collar_padding,
      NULLIF(v_item->>'closure_type', '')::closure_type,
      NULLIF(v_item->>'closure_visibility', '')::closure_visibility,
      NULLIF(v_item->>'additions', ''), NULLIF(v_item->>'embroidery', ''),
      CASE WHEN jsonb_typeof(v_item->'attributes') = 'object' THEN v_item->'attributes' ELSE '{}'::jsonb END,
      -- The customer's measurements as they are now: a later edit to the
      -- customer must not change what this order was cut to.
      v_measurements,
      v_doc->'lines'->(v_idx - 1)->>'taxType',
      (v_doc->'lines'->(v_idx - 1)->>'netAfter')::numeric,
      (v_doc->'lines'->(v_idx - 1)->>'taxAfter')::numeric,
      (v_doc->'lines'->(v_idx - 1)->>'discount')::numeric,
      COALESCE((v_offres->'lineDiscounts'->>(v_idx - 1))::numeric, 0),
      NULLIF(v_offres->'lineOfferIds'->>(v_idx - 1), '')::uuid
    );
  END LOOP;

  INSERT INTO public.order_history (tenant_id, order_id, status, notes, updated_by_staff, updated_by_name)
  VALUES (v_tenant, p_operation_id, v_status,
          NULLIF(concat_ws(' — ', NULLIF(coalesce(p_order->>'history_note', ''), ''), v_removed_note) || public.app_offline_note(), ''),
          v_staff, COALESCE(v_staff_name, 'Staff'));

  -- Deposit: needs the caller's own open shift, so the till sees it. Without
  -- one the order is still saved and the deposit is left for the order screen.
  IF v_paid > 0 THEN
    SELECT id INTO v_shift FROM public.shifts
     WHERE tenant_id = v_tenant AND staff_id = v_staff AND status = 'open'
     ORDER BY start_time DESC LIMIT 1;
    IF v_shift IS NULL THEN
      v_deposit_skipped := true;
    ELSIF v_parts IS NOT NULL THEN
      PERFORM public.record_order_payment_split(
        md5('tailoring-deposit:' || p_operation_id::text)::uuid,
        p_operation_id, v_parts, v_shift, NULL, NULL
      );
    ELSE
      PERFORM public.record_order_payment(
        md5('tailoring-deposit:' || p_operation_id::text)::uuid,
        p_operation_id, v_paid, v_method, v_shift,
        NULLIF(p_order->>'deposit_note', ''), NULL, NULL
      );
    END IF;
  END IF;

  SELECT to_jsonb(o) INTO v_order FROM public.orders o WHERE o.id = p_operation_id;

  v_result := jsonb_build_object(
    'order', v_order,
    'deposit_skipped', v_deposit_skipped,
    'replayed', false
  );

  INSERT INTO public.stock_operations (operation_id, tenant_id, kind, result)
  VALUES (v_op_key, v_tenant, 'create_tailoring_order', v_result);

  RETURN v_result;
END $function$;

REVOKE EXECUTE ON FUNCTION public.create_tailoring_order(uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_tailoring_order(uuid, jsonb, jsonb) TO authenticated;
