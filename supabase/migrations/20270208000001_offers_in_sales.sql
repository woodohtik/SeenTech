-- seen-promotional-offers-task.md, phase 4: the sale and the order apply the
-- promotional offers on the server.
--
--   * create_pos_sale and create_tailoring_order: the shop's offers in force
--     (app_active_offers: at the sale's time -- an offline sale's own time --
--     and in its branch), less the ones the staff removed (p_invoice /
--     p_order 'excluded_offers', question 5, noted in the order's history),
--     worked out by app_offers_apply on the server's own prices; each line's
--     share goes into the tax engine before the manual discount, whose
--     permission (action.discount) and role cap stay on the manual discount
--     only. The order keeps offer_discount_amount (in the same terms as its
--     discount_amount: net for a sale, as paid for a tailoring order) and the
--     snapshot (applied_offers); each line its offer_discount and offer_id.
--     A wholesale customer takes no offer (question 6).
--   * update_tailoring_order: from the order's snapshot (question 8).
--   * convert_quote_to_order: passes no_offers (question 7).
--   * The same p_operation_id gives the recorded result, as before.
-- Each function is redefined from its snapshot in supabase/schema/functions/;
-- nothing is removed from any of them.
--
-- Test: supabase/tests/offers_sales_test.sql
-- Rollback: supabase/rollbacks/20270208_offers_in_sales.down.sql

-- The offers a sale takes: those given, less the ones removed (question 5).
CREATE OR REPLACE FUNCTION public.app_offers_pick(p_offers jsonb, p_excluded jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(jsonb_agg(o ORDER BY n), '[]'::jsonb)
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_offers) = 'array' THEN p_offers ELSE '[]'::jsonb END) WITH ORDINALITY AS t(o, n)
   WHERE NOT COALESCE(jsonb_typeof(p_excluded) = 'array' AND p_excluded ? (o->>'id'), false);
$$;

-- The note for the order's history: the offers the staff removed, by name.
CREATE OR REPLACE FUNCTION public.app_offers_removed_note(p_offers jsonb, p_excluded jsonb)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT 'بدون عرض: ' || string_agg(o->>'name', '، ' ORDER BY n)
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_offers) = 'array' THEN p_offers ELSE '[]'::jsonb END) WITH ORDINALITY AS t(o, n)
   WHERE COALESCE(jsonb_typeof(p_excluded) = 'array' AND p_excluded ? (o->>'id'), false);
$$;

-- What an order keeps of the offers that applied: each with its whole rule,
-- so it prints, and an edit works it out again, even after the offer changes.
CREATE OR REPLACE FUNCTION public.app_offers_snapshot(p_offers jsonb, p_result jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_agg(a || jsonb_build_object('rule',
           (SELECT o FROM jsonb_array_elements(p_offers) AS x(o) WHERE o->>'id' = a->>'id' LIMIT 1)) ORDER BY n)
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_result->'applied') = 'array' THEN p_result->'applied' ELSE '[]'::jsonb END)
         WITH ORDINALITY AS t(a, n);
$$;

CREATE OR REPLACE FUNCTION public.create_pos_sale(p_operation_id uuid, p_order jsonb, p_items jsonb, p_invoice jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant              uuid;
  v_staff               uuid;
  v_staff_name          text;
  v_branch              uuid;
  v_shift               uuid;
  v_order_id            uuid := p_operation_id;
  v_tracking_token      uuid;
  v_op_key              text;
  v_line_no             int := 0;
  v_existing            jsonb;
  v_item                jsonb;
  v_item_id             uuid;
  v_variant_id          uuid;
  v_effective_price     numeric;
  v_catalog_price       numeric;
  v_variant_adjustment  numeric;
  v_variant_override    numeric;
  v_wholesale_price     numeric;
  v_wholesale_customer  boolean := false;
  v_conflicts           int := 0;
  v_prev_hash           text;
  v_invoice_hash        text;
  v_invoice_id          uuid;

  v_tax_enabled         boolean;
  v_vat_rate_pct        numeric;
  v_tax_fraction        numeric;
  v_seller_name         text;
  v_seller_trn          text;
  v_buyer_trn           text;
  v_qr_code             text;
  v_subtotal_exvat      numeric := 0;
  v_gross_before        numeric;
  v_max_discount_pct    numeric;
  v_discount_type       text;
  v_discount_value      numeric;
  v_discount_gross      numeric;
  v_total_amount        numeric;
  v_discounted_subtotal numeric;
  v_tax_amount          numeric;
  v_discount_amount     numeric;
  v_paid_amount         numeric;

  v_order_number        bigint;
  v_invoice_number      bigint;
  v_invoice_number_str  text;
  v_now                 timestamptz := now();
  v_shift_start         timestamptz;
  v_sold_at             timestamptz;
  v_block               record;
  v_slot                int;
  v_items_resolved      jsonb := '[]'::jsonb;
  v_line_tax_type       text;
  v_doc                 jsonb;
  -- seen-promotional-offers-task.md, phase 4: the offers.
  v_item_category       text;
  v_item_is_service     boolean;
  v_offers              jsonb;
  v_offres              jsonb;
  v_removed_note        text;
  v_ord                 bigint;
  -- seen-cutting-fabric-pos-orders-fix-task.md: each line's row (by position) and whether cloth was taken.
  v_line_ids            uuid[] := '{}';
  v_line_id             uuid;
  v_fabric_taken        boolean := false;
BEGIN
  IF p_operation_id IS NULL THEN
    RAISE EXCEPTION 'operation_id مطلوب لمنع تكرار البيع' USING ERRCODE = '22023';
  END IF;

  v_tenant := public.app_current_tenant_id();
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_op_key := 'pos_sale:' || p_operation_id::text;
  -- P6 (MONEY-17): one operation at a time -- a concurrent repeat waits here,
  -- then finds the sale recorded and returns it as replayed.
  PERFORM pg_advisory_xact_lock(hashtext(v_op_key));

  SELECT result INTO v_existing
    FROM public.stock_operations
   WHERE operation_id = v_op_key AND tenant_id = v_tenant;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  v_staff := public.app_actor_staff_id();

  -- POS-12 / payments.collect gate: a sale without the ability to collect
  -- payment shouldn't be allowed at all, so this blocks the whole sale up
  -- front rather than only the payment-recording insert further down.
  IF NOT public.app_has_permission('payments.collect') THEN
    RAISE EXCEPTION 'لا تملك صلاحية استلام الدفعات' USING ERRCODE = '42501';
  END IF;

  SELECT name INTO v_staff_name FROM public.staff WHERE id = v_staff;

  -- Require the caller's own open shift (POS-07): no more trusting a
  -- client-supplied branch_id/shift_id, and no more silently skipping
  -- stock deduction when shift_id is NULL. branch_id is derived from the
  -- shift, never from the client.
  v_shift := NULLIF(p_order->>'shift_id', '')::uuid;
  IF v_shift IS NULL THEN
    RAISE EXCEPTION 'لا توجد وردية مفتوحة -- افتح وردية قبل البيع' USING ERRCODE = '22023';
  END IF;

  SELECT id, branch_id, start_time INTO v_shift, v_branch, v_shift_start
    FROM public.shifts
   WHERE id = v_shift AND tenant_id = v_tenant AND staff_id = v_staff AND status = 'open'
   FOR SHARE;
  IF v_shift IS NULL THEN
    RAISE EXCEPTION 'الوردية المحدَّدة غير مفتوحة أو لا تخصّك' USING ERRCODE = '22023';
  END IF;

  -- seen-readiness-fixes-task.md P3.2 (RELIABILITY-02): a sale made offline
  -- keeps the moment it was made -- the time its receipt printed -- as long
  -- as that falls inside its shift and is not in the future. Anything else
  -- (or unreadable) is now, as before.
  BEGIN
    v_sold_at := NULLIF(p_order->>'sold_at', '')::timestamptz;
  EXCEPTION WHEN others THEN
    v_sold_at := NULL;
  END;
  IF v_sold_at IS NOT NULL AND v_sold_at <= now() + interval '2 minutes'
     AND v_sold_at >= v_shift_start - interval '1 minute' THEN
    v_now := LEAST(v_sold_at, now());
  END IF;

  -- Resolve each item's real price from the catalog instead of trusting
  -- the client, and build a resolved items array carrying the
  -- authoritative price so the insert loop below and the totals
  -- computation agree on the exact same number. Gated on item_id being
  -- present and resolvable -- NOT on the client-declared type -- so a
  -- line mislabeled 'custom' while still pointing at a real catalog item
  -- cannot dodge catalog pricing.
  -- seen-open-verticals-task.md, wave 1 (fabric stores): a wholesale customer
  -- of this shop pays a product's wholesale price where it has one.
  v_wholesale_customer := EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = NULLIF(p_order->>'customer_id', '')::uuid AND tenant_id = v_tenant AND price_level = 'wholesale');

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    IF NULLIF(v_item->>'item_id', '') IS NOT NULL THEN
      v_item_id := (v_item->>'item_id')::uuid;
      v_variant_id := NULLIF(v_item->>'variant_id', '')::uuid;

      SELECT price_per_unit, tax_type, wholesale_price, category_key, is_service
        INTO v_catalog_price, v_line_tax_type, v_wholesale_price, v_item_category, v_item_is_service
        FROM public.inventory_items
       WHERE id = v_item_id AND tenant_id = v_tenant;
      IF v_catalog_price IS NULL THEN
        RAISE EXCEPTION 'صنف غير موجود في كتالوج هذا المتجر' USING ERRCODE = '22023';
      END IF;

      v_variant_adjustment := 0;
      v_variant_override := NULL;
      IF v_variant_id IS NOT NULL THEN
        -- seen-product-variants-barcode-po-price-task.md: a variant's own
        -- price (price_override) when it has one; otherwise it follows the
        -- product's price (plus its old adjustment, kept for compatibility).
        SELECT price_adjustment, price_override INTO v_variant_adjustment, v_variant_override
          FROM public.inventory_variants
         WHERE id = v_variant_id AND item_id = v_item_id AND tenant_id = v_tenant;
        IF v_variant_adjustment IS NULL THEN
          RAISE EXCEPTION 'سمة الصنف غير موجودة' USING ERRCODE = '22023';
        END IF;
      END IF;

      v_effective_price := COALESCE(v_variant_override, v_catalog_price + COALESCE(v_variant_adjustment, 0));
      IF v_wholesale_customer AND v_wholesale_price IS NOT NULL THEN
        v_effective_price := v_wholesale_price;
      END IF;
    ELSE
      -- true bespoke line: no catalog item_id at all, the tailor's own
      -- quoted price is authoritative, just validated non-negative.
      v_effective_price := GREATEST(COALESCE((v_item->>'price')::numeric, 0), 0);
      v_item_category := NULL;
      v_item_is_service := NULL;
      -- A bespoke line's tax type is the one the cashier saw (no catalog row to read it from).
      v_line_tax_type := v_item->>'taxType';
    END IF;

    v_subtotal_exvat := v_subtotal_exvat
      + ROUND(v_effective_price * COALESCE((v_item->>'quantity')::numeric, 0), 2);

    v_items_resolved := v_items_resolved || jsonb_build_object(
      'item', v_item, 'price', v_effective_price,
      'quantity', COALESCE((v_item->>'quantity')::numeric, 0),
      'taxType', CASE WHEN v_line_tax_type IN ('inclusive', 'exempt') THEN v_line_tax_type ELSE 'exclusive' END,
      -- The line as the offers engine sees it (a wholesale customer takes no offer: question 6).
      'offerLine', jsonb_build_object(
        'kind', CASE WHEN NULLIF(v_item->>'item_id', '') IS NULL
                     THEN CASE WHEN v_item->>'type' = 'custom' THEN 'tailoring' ELSE 'product' END
                     WHEN v_item_is_service THEN 'service' ELSE 'product' END,
        'price', v_effective_price, 'quantity', COALESCE((v_item->>'quantity')::numeric, 0),
        'garmentType', v_item->>'garment_type', 'categoryKey', v_item_category,
        'itemId', NULLIF(v_item->>'item_id', ''), 'wholesale', v_wholesale_customer));
  END LOOP;

  -- Pricing engine: single tenant-wide VAT rate (see migration header note
  -- on why there is no real per-item tax type yet). total_amount is
  -- derived by subtracting the (capped) discount from the VAT-inclusive
  -- total directly, so it is exact by construction regardless of
  -- discount type; subtotal/tax are then split back out of that exact
  -- total for display/storage, which can differ from each other by at
  -- most one halala of rounding -- never from the real total charged.
  SELECT is_tax_enabled, default_tax_rate, name, vat_number
    INTO v_tax_enabled, v_vat_rate_pct, v_seller_name, v_seller_trn
    FROM public.tenants WHERE id = v_tenant;
  v_tax_enabled := COALESCE(v_tax_enabled, false);
  v_tax_fraction := CASE WHEN v_tax_enabled THEN COALESCE(v_vat_rate_pct, 15) / 100 ELSE 0 END;

  v_buyer_trn := NULLIF(p_invoice->>'vat_number', '');

  -- ZATCA Phase 0 (already enforced client-side): a tax invoice may never
  -- be issued under a blank/fabricated seller identity. Re-enforced here
  -- server-side now that the client is no longer the one deciding whether
  -- an invoice is needed -- a cashier bypassing the UI must hit the same
  -- wall, not a different, looser one.
  IF (v_tax_enabled OR v_buyer_trn IS NOT NULL)
     AND (COALESCE(v_seller_name, '') = '' OR COALESCE(v_seller_trn, '') = '') THEN
    RAISE EXCEPTION 'أكمل الاسم التجاري والرقم الضريبي في الإعدادات قبل إصدار أي فاتورة'
      USING ERRCODE = '22023';
  END IF;

  v_max_discount_pct := public.app_max_discount_percent();
  v_discount_type := COALESCE(p_invoice->>'discount_type', 'percent');
  v_discount_value := GREATEST(COALESCE((p_invoice->>'discount_value')::numeric, 0), 0);

  -- POS-12 / action.discount gate: only a requested discount (value > 0)
  -- is gated -- discount_value: 0 (no discount requested) must never be
  -- blocked even when this staff member's action.discount is false.
  IF v_discount_value > 0 AND NOT public.app_has_permission('action.discount') THEN
    RAISE EXCEPTION 'لا تملك صلاحية منح خصم' USING ERRCODE = '42501';
  END IF;

  -- seen-readiness-fixes-task.md P1.1: the one tax engine (app_tax_document,
  -- the same rules as src/shared/taxEngine.ts): each line by its own tax type
  -- (the catalog item's tax_type), the discount off what the customer pays,
  -- shared over the lines, and the document = the sum of its lines.
  -- seen-promotional-offers-task.md, phase 4: the shop's offers in force at the
  -- sale's time (an offline sale: when it was sold) and in its branch, less the
  -- ones the cashier removed (question 5), worked out here -- the browser's
  -- figures are never taken. Each line's share comes off it before the tax
  -- engine; the manual discount and the role's cap work on what is left.
  v_offers := public.app_offers_pick(public.app_active_offers(v_now, v_branch), p_invoice->'excluded_offers');
  v_offres := public.app_offers_apply(v_offers,
    (SELECT coalesce(jsonb_agg(x->'offerLine' ORDER BY o), '[]'::jsonb) FROM jsonb_array_elements(v_items_resolved) WITH ORDINALITY AS t(x, o)));
  v_removed_note := public.app_offers_removed_note(public.app_active_offers(v_now, v_branch), p_invoice->'excluded_offers');

  v_doc := public.app_tax_document(
    (SELECT coalesce(jsonb_agg(jsonb_build_object('price', x->'price', 'quantity', x->'quantity', 'taxType', x->'taxType',
                                                  'offerDiscount', v_offres->'lineDiscounts'->((o - 1)::int)) ORDER BY o), '[]'::jsonb)
       FROM jsonb_array_elements(v_items_resolved) WITH ORDINALITY AS t(x, o)),
    v_tax_fraction, v_discount_type, v_discount_value, v_max_discount_pct);
  v_gross_before        := (v_doc->>'grossBefore')::numeric;
  v_subtotal_exvat      := (v_doc->>'netBefore')::numeric;
  v_discount_gross      := (v_doc->>'discountGross')::numeric;
  v_total_amount        := (v_doc->>'total')::numeric;
  v_discounted_subtotal := (v_doc->>'subtotal')::numeric;
  v_tax_amount          := (v_doc->>'tax')::numeric;
  v_discount_amount     := (v_doc->>'discountNet')::numeric;

  v_paid_amount := COALESCE((p_order->>'paid_amount')::numeric, 0);
  IF v_paid_amount > v_total_amount THEN
    RAISE EXCEPTION 'المبلغ المدفوع (%) أكبر من إجمالي الفاتورة (%)', v_paid_amount, v_total_amount
      USING ERRCODE = '22023';
  END IF;

  -- P3.2: the numbers printed offline. Slot n of a block this shop reserved
  -- in advance (reserve_offline_numbers) -- taken from the shop's own
  -- counters, so they can never clash with numbers given out online; the
  -- unique indexes on (tenant_id, order_number / invoice_number) refuse a
  -- slot used twice.
  IF p_order ? 'offline_number' THEN
    BEGIN
      v_slot := (p_order->'offline_number'->>'slot')::int;
      SELECT * INTO v_block FROM public.offline_number_blocks
       WHERE id = (p_order->'offline_number'->>'block_id')::uuid AND tenant_id = v_tenant;
    EXCEPTION WHEN others THEN
      v_block := NULL;
    END;
    IF v_block.id IS NULL OR v_slot IS NULL OR v_slot < 0 OR v_slot >= v_block.size THEN
      RAISE EXCEPTION 'رقم الفاتورة المحجوز لهذا الجهاز غير صالح' USING ERRCODE = '22023';
    END IF;
    v_order_number := v_block.order_from + v_slot;
    v_invoice_number := v_block.invoice_from + v_slot;
  ELSE
    SELECT order_number, invoice_number INTO v_order_number, v_invoice_number
      FROM public.allocate_tenant_sale_numbers(v_tenant);
  END IF;
  v_invoice_number_str := 'INV-' || v_invoice_number::text;

  -- QR must be built from the real, server-computed total/tax -- computing
  -- it from client numbers before this point would be exactly the "browser
  -- is the source of truth" problem this whole migration closes.
  v_qr_code := CASE WHEN (v_tax_enabled OR v_buyer_trn IS NOT NULL)
    THEN public.zatca_qr_payload(v_seller_name, v_seller_trn, v_now, v_total_amount::text, v_tax_amount::text)
    ELSE NULL
  END;

  INSERT INTO public.orders (
    id, tenant_id, branch_id, shift_id, customer_id, customer_name,
    order_number, status, payment_method, total_amount, paid_amount,
    tax_rate, tax_amount, discount_amount, order_date, delivery_date,
    qr_code, notes, created_by, created_at, kind,
    offer_discount_amount, applied_offers
  ) VALUES (
    v_order_id, v_tenant, v_branch, v_shift,
    NULLIF(p_order->>'customer_id', '')::uuid,
    p_order->>'customer_name',
    v_order_number,
    (p_order->>'status')::order_status,
    (p_order->>'payment_method')::payment_method,
    v_total_amount, v_paid_amount,
    v_tax_fraction, v_tax_amount, v_discount_amount,
    v_now, (p_order->>'delivery_date')::timestamptz,
    v_qr_code, p_order->>'notes',
    v_staff, v_now, 'pos_sale',
    COALESCE((v_doc->>'offerDiscountNet')::numeric, 0), public.app_offers_snapshot(v_offers, v_offres)
  )
  RETURNING tracking_token INTO v_tracking_token;

  FOR v_item, v_effective_price, v_ord IN
    SELECT e->'item', (e->>'price')::numeric, o FROM jsonb_array_elements(v_items_resolved) WITH ORDINALITY AS t(e, o)
  LOOP
    INSERT INTO public.order_items (
      tenant_id, order_id, type, status, item_id, variant_id, name, garment_type, fabric,
      fabric_id, quantity, selected_unit, consumed_meters, price,
      closure_type, closure_visibility, collar_type, cuff_type, pocket_type,
      chest_style, shoulder_style, cutting_type, collar_padding, additions, embroidery, measurements,
      tax_type, line_net, line_tax, line_discount, offer_discount, offer_id
    ) VALUES (
      v_tenant, v_order_id,
      (v_item->>'type')::order_item_type,
      NULLIF(v_item->>'status', '')::order_status,
      NULLIF(v_item->>'item_id', '')::uuid,
      NULLIF(v_item->>'variant_id', '')::uuid,
      v_item->>'name', v_item->>'garment_type', v_item->>'fabric',
      NULLIF(v_item->>'fabric_id', '')::uuid,
      (v_item->>'quantity')::numeric,
      NULLIF(v_item->>'selected_unit', '')::inventory_unit,
      NULLIF(v_item->>'consumed_meters', '')::numeric,
      v_effective_price,
      NULLIF(v_item->>'closure_type', '')::closure_type,
      NULLIF(v_item->>'closure_visibility', '')::closure_visibility,
      v_item->>'collar_type', v_item->>'cuff_type', v_item->>'pocket_type',
      v_item->>'chest_style', v_item->>'shoulder_style', v_item->>'cutting_type',
      NULLIF(v_item->>'collar_padding', '')::collar_padding,
      v_item->>'additions', v_item->>'embroidery',
      COALESCE(v_item->'measurements', '{}'::jsonb),
      v_doc->'lines'->((v_ord - 1)::int)->>'taxType',
      (v_doc->'lines'->((v_ord - 1)::int)->>'netAfter')::numeric,
      (v_doc->'lines'->((v_ord - 1)::int)->>'taxAfter')::numeric,
      (v_doc->'lines'->((v_ord - 1)::int)->>'discount')::numeric,
      COALESCE((v_offres->'lineDiscounts'->>((v_ord - 1)::int))::numeric, 0),
      NULLIF(v_offres->'lineOfferIds'->>((v_ord - 1)::int), '')::uuid
    )
    RETURNING id INTO v_line_id;
    v_line_ids := v_line_ids || v_line_id;
  END LOOP;

  INSERT INTO public.order_history (
    tenant_id, order_id, status, notes, updated_by_staff, updated_by_name, updated_at
  ) VALUES (
    v_tenant, v_order_id, (p_order->>'status')::order_status,
    'إنشاء الطلب عبر نقطة البيع' || COALESCE(' — ' || v_removed_note, '') || public.app_offline_note(), v_staff, COALESCE(v_staff_name, 'System'), v_now
  );

  INSERT INTO public.zatca_invoice_chain_state (tenant_id)
  VALUES (v_tenant)
  ON CONFLICT (tenant_id) DO NOTHING;

  SELECT last_invoice_hash INTO v_prev_hash
    FROM public.zatca_invoice_chain_state
   WHERE tenant_id = v_tenant
   FOR UPDATE;

  v_invoice_hash := encode(
    extensions.digest(
      COALESCE(v_prev_hash, '') || '|' || v_tenant::text || '|' ||
      v_invoice_number_str || '|' || v_total_amount::text || '|' ||
      v_tax_amount::text || '|' || v_now::text,
      'sha256'
    ),
    'base64'
  );

  UPDATE public.zatca_invoice_chain_state
     SET last_invoice_hash = v_invoice_hash, last_invoice_id = v_order_id, updated_at = v_now
   WHERE tenant_id = v_tenant;

  INSERT INTO public.tax_invoices (
    tenant_id, order_id, invoice_number, customer_id, customer_name,
    subtotal, tax_rate, tax_amount, discount_amount, paid_amount, total_amount,
    vat_number, qr_payload, issued_at, created_at, status, notes,
    invoice_hash, previous_invoice_hash
  ) VALUES (
    v_tenant, v_order_id, v_invoice_number_str,
    NULLIF(p_order->>'customer_id', '')::uuid, p_order->>'customer_name',
    v_discounted_subtotal, v_tax_fraction,
    v_tax_amount, v_discount_amount,
    v_paid_amount, v_total_amount,
    v_buyer_trn, v_qr_code,
    v_now, v_now,
    'issued', p_invoice->>'notes',
    v_invoice_hash, v_prev_hash
  )
  RETURNING id INTO v_invoice_id;

  IF v_paid_amount > 0 THEN
    INSERT INTO public.payments (tenant_id, order_id, invoice_id, shift_id, amount, method, received_by, notes)
    VALUES (v_tenant, v_order_id, v_invoice_id, v_shift, v_paid_amount,
            -- P1.3 (MONEY-03): "partial" describes the order; the money paid now
            -- is cash (or what the cashier chose), so the shift counts it.
            CASE WHEN p_order->>'payment_method' = 'partial'
                 THEN COALESCE(NULLIF(p_order->>'paid_method', ''), 'cash')
                 ELSE p_order->>'payment_method' END::payment_method,
            v_staff, 'بيع نقطة البيع');
  END IF;

  INSERT INTO public.employee_activity_logs (
    tenant_id, staff_id, staff_name, action, details, occurred_at
  ) VALUES (
    v_tenant, v_staff, COALESCE(v_staff_name, 'System'), 'create_invoice',
    'تم إنشاء فاتورة جديدة بقيمة ' || v_total_amount::text || ' للعميل ' || (p_order->>'customer_name'),
    v_now
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    -- S-19: the line number is part of the key, so two lines of the same item both move stock.
    v_line_no := v_line_no + 1;
    IF NULLIF(v_item->>'item_id', '') IS NOT NULL THEN
      v_item_id := (v_item->>'item_id')::uuid;
      v_variant_id := NULLIF(v_item->>'variant_id', '')::uuid;
      BEGIN
        -- seen-open-verticals-task.md, wave 1: a service (an alteration,
        -- labour, installation) has no stock -- nothing to take.
        IF NOT EXISTS (SELECT 1 FROM public.inventory_items WHERE id = v_item_id AND tenant_id = v_tenant AND is_service) THEN
        PERFORM public.apply_stock_movement(
          v_op_key || ':item:' || (v_item->>'item_id') || COALESCE(':variant:' || (v_item->>'variant_id'), '') || ':line:' || v_line_no,
          v_branch, v_item_id,
          -abs(COALESCE((v_item->>'quantity')::numeric, 0)), 'sale', v_order_id, 'pos_sale',
          v_variant_id
        );
        -- Roll tracking (wave 1): the metres off the scanned roll, else the oldest.
        PERFORM public.app_take_from_rolls(v_tenant, v_branch, v_item_id, v_variant_id,
          abs(COALESCE((v_item->>'quantity')::numeric, 0)), v_item->>'roll_id');
        END IF;
      EXCEPTION WHEN SQLSTATE '23514' THEN
        v_conflicts := v_conflicts + 1;
        UPDATE public.order_items
           SET stock_conflict = true, stock_conflict_reason = SQLERRM
         WHERE order_id = v_order_id AND item_id = v_item_id
           AND variant_id IS NOT DISTINCT FROM v_variant_id AND tenant_id = v_tenant;
      END;
    ELSIF (v_item->>'type') = 'custom'
          AND NULLIF(v_item->>'fabric_id', '') IS NOT NULL
          AND (v_item->>'fabric_id') <> 'custom'
          AND NULLIF(v_item->>'consumed_meters', '') IS NOT NULL THEN
      v_item_id := (v_item->>'fabric_id')::uuid;
      BEGIN
        PERFORM public.apply_stock_movement(
          v_op_key || ':fabric:' || (v_item->>'fabric_id') || ':line:' || v_line_no,
          v_branch, v_item_id,
          -abs((v_item->>'consumed_meters')::numeric), 'sale', v_order_id, 'pos_sale'
        );
        -- What this line took from stock at the sale: cutting moves only the difference.
        UPDATE public.order_items
           SET fabric_taken_meters = abs((v_item->>'consumed_meters')::numeric)
         WHERE id = v_line_ids[v_line_no];
        v_fabric_taken := v_fabric_taken OR abs((v_item->>'consumed_meters')::numeric) > 0;
      EXCEPTION WHEN SQLSTATE '23514' THEN
        v_conflicts := v_conflicts + 1;
        UPDATE public.order_items
           SET stock_conflict = true, stock_conflict_reason = SQLERRM
         WHERE order_id = v_order_id AND fabric_id = v_item_id AND tenant_id = v_tenant;
      END;
    END IF;
  END LOOP;

  IF v_fabric_taken THEN
    UPDATE public.orders SET fabric_deducted_at = v_now WHERE id = v_order_id;
  END IF;

  INSERT INTO public.stock_operations (operation_id, tenant_id, kind, result)
  VALUES (v_op_key, v_tenant, 'pos_sale',
          jsonb_build_object(
            'order_id', v_order_id, 'stock_conflicts', v_conflicts, 'tracking_token', v_tracking_token,
            'order_number', v_order_number, 'invoice_number', v_invoice_number_str,
            'subtotal', v_discounted_subtotal, 'discount_amount', v_discount_amount,
            'tax_amount', v_tax_amount, 'tax_rate', v_tax_fraction, 'total_amount', v_total_amount,
            'paid_amount', v_paid_amount, 'qr_code', v_qr_code,
            'offer_discount', COALESCE((v_doc->>'offerDiscount')::numeric, 0), 'applied_offers', v_offres->'applied'
          ));

  RETURN jsonb_build_object(
    'order_id', v_order_id, 'stock_conflicts', v_conflicts, 'replayed', false, 'tracking_token', v_tracking_token,
    'order_number', v_order_number, 'invoice_number', v_invoice_number_str,
    'subtotal', v_discounted_subtotal, 'discount_amount', v_discount_amount,
    'tax_amount', v_tax_amount, 'tax_rate', v_tax_fraction, 'total_amount', v_total_amount,
    'paid_amount', v_paid_amount, 'qr_code', v_qr_code,
    'offer_discount', COALESCE((v_doc->>'offerDiscount')::numeric, 0), 'applied_offers', v_offres->'applied'
  );
END $function$;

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

CREATE OR REPLACE FUNCTION public.update_tailoring_order(p_operation_id uuid, p_order_id uuid, p_changes jsonb, p_items jsonb, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant      uuid := public.app_current_tenant_id();
  v_staff       uuid;
  v_staff_name  text;
  v_op_key      text;
  v_existing    jsonb;
  v_order       record;
  v_changes     jsonb := COALESCE(p_changes, '{}'::jsonb);
  v_occasion    date;
  v_urgent      boolean;
  v_reason      text := NULLIF(btrim(COALESCE(p_reason, '')), '');
  v_notes       text[] := '{}';
  v_delivery    timestamptz;
  v_tailor      uuid;
  v_new_notes   text;
  v_tax_enabled boolean;
  v_tax_type    text;
  v_rate_pct    numeric;
  v_rate        numeric;
  v_discount    numeric;
  v_doc         jsonb;
  -- seen-promotional-offers-task.md, phase 4: the offers, from the order's snapshot.
  v_snapshot    jsonb;
  v_offers      jsonb;
  v_offres      jsonb;
  v_removed     text;
  v_wholesale   boolean;
  v_total       numeric;
  v_measure     jsonb;
  v_item        jsonb;
  v_idx         int := 0;
  v_fabric_id   uuid;
  v_result      jsonb;
BEGIN
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT public.app_has_permission('orders.edit') THEN
    RAISE EXCEPTION 'لا تملك صلاحية تعديل الطلبات' USING ERRCODE = '42501';
  END IF;

  v_op_key := 'update_tailoring_order:' || p_operation_id::text;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_op_key, 0));
  SELECT result INTO v_existing FROM public.stock_operations WHERE operation_id = v_op_key AND tenant_id = v_tenant;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  v_staff := public.app_actor_staff_id();
  SELECT name INTO v_staff_name FROM public.staff WHERE id = v_staff;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND tenant_id = v_tenant FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_order.kind IS DISTINCT FROM 'tailoring' THEN
    RAISE EXCEPTION 'يُعدَّل من هنا طلب التفصيل فقط' USING ERRCODE = '22023';
  END IF;
  IF v_order.status IN ('delivered', 'cancelled') THEN
    RAISE EXCEPTION 'لا يُعدَّل طلب تم تسليمه أو إلغاؤه' USING ERRCODE = '22023';
  END IF;

  -- Always allowed: delivery date, tailor, notes.
  IF v_changes ? 'delivery_date' THEN
    BEGIN
      v_delivery := NULLIF(v_changes->>'delivery_date', '')::timestamptz;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'موعد التسليم غير صالح' USING ERRCODE = '22023';
    END;
    IF v_delivery IS NULL THEN
      RAISE EXCEPTION 'موعد التسليم مطلوب' USING ERRCODE = '22023';
    END IF;
    IF v_delivery IS DISTINCT FROM v_order.delivery_date THEN
      UPDATE public.orders SET delivery_date = v_delivery WHERE id = p_order_id;
      v_notes := v_notes || ('موعد التسليم: ' || to_char(v_delivery AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD'));
    END IF;
  END IF;

  IF v_changes ? 'assigned_tailor_id' THEN
    v_tailor := NULLIF(v_changes->>'assigned_tailor_id', '')::uuid;
    IF v_tailor IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.staff WHERE id = v_tailor AND tenant_id = v_tenant AND status = 'active') THEN
      RAISE EXCEPTION 'الخياط غير موجود في هذا المحل' USING ERRCODE = '22023';
    END IF;
    IF v_tailor IS DISTINCT FROM v_order.assigned_tailor_id THEN
      UPDATE public.orders SET assigned_tailor_id = v_tailor WHERE id = p_order_id;
      v_notes := v_notes || ('الخياط: ' || COALESCE((SELECT name FROM public.staff WHERE id = v_tailor), 'بلا خياط'));
    END IF;
  END IF;

  -- seen-open-verticals-task.md, wave 1: the occasion's date and the urgent mark
  -- (always allowed, like the delivery date).
  IF v_changes ? 'occasion_date' THEN
    BEGIN
      v_occasion := NULLIF(v_changes->>'occasion_date', '')::date;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'تاريخ المناسبة غير صالح' USING ERRCODE = '22023';
    END;
    IF v_occasion IS DISTINCT FROM v_order.occasion_date THEN
      UPDATE public.orders SET occasion_date = v_occasion WHERE id = p_order_id;
      v_notes := v_notes || ('تاريخ المناسبة: ' || COALESCE(to_char(v_occasion, 'YYYY-MM-DD'), 'بلا'));
    END IF;
  END IF;

  IF v_changes ? 'is_urgent' THEN
    v_urgent := COALESCE((v_changes->>'is_urgent')::boolean, false);
    IF v_urgent IS DISTINCT FROM v_order.is_urgent THEN
      UPDATE public.orders SET is_urgent = v_urgent WHERE id = p_order_id;
      v_notes := v_notes || (CASE WHEN v_urgent THEN 'مستعجل' ELSE 'غير مستعجل' END);
    END IF;
  END IF;

  IF v_changes ? 'notes' THEN
    v_new_notes := NULLIF(btrim(COALESCE(v_changes->>'notes', '')), '');
    -- A B2B order keeps its metadata; only the free text inside it changes.
    IF v_order.notes LIKE '__B2B_METADATA__:%' THEN
      v_new_notes := '__B2B_METADATA__:' || jsonb_set(
        substr(v_order.notes, length('__B2B_METADATA__:') + 1)::jsonb, '{originalNotes}', to_jsonb(COALESCE(v_new_notes, '')))::text;
    END IF;
    IF v_new_notes IS DISTINCT FROM v_order.notes THEN
      UPDATE public.orders SET notes = v_new_notes WHERE id = p_order_id;
      v_notes := v_notes || 'الملاحظات'::text;
    END IF;
  END IF;

  -- The lines: before cutting, and before any tax invoice.
  IF p_items IS NOT NULL THEN
    IF v_order.fabric_deducted_at IS NOT NULL THEN
      RAISE EXCEPTION 'بعد القص يمكن تعديل موعد التسليم والخياط والملاحظات فقط' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.tax_invoices WHERE order_id = p_order_id) THEN
      RAISE EXCEPTION 'للطلب فاتورة ضريبية -- يُعدَّل مبلغه بإشعار دائن لا بالتعديل' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
      RAISE EXCEPTION 'الطلب يحتاج صنفاً واحداً على الأقل' USING ERRCODE = '22023';
    END IF;

    v_discount := v_order.discount_amount;
    IF v_changes ? 'discount_amount' THEN
      v_discount := GREATEST(COALESCE(NULLIF(v_changes->>'discount_amount', '')::numeric, 0), 0);
      IF v_discount IS DISTINCT FROM COALESCE(v_order.discount_amount, 0) AND NOT public.app_has_permission('action.discount') THEN
        RAISE EXCEPTION 'لا تملك صلاحية الخصم' USING ERRCODE = '42501';
      END IF;
    END IF;

    SELECT r.enabled, r.tax_type, r.rate_pct INTO v_tax_enabled, v_tax_type, v_rate_pct
      FROM public.tenant_tax_rules(v_tenant) r;
    v_rate := CASE WHEN v_tax_enabled AND v_tax_type <> 'exempt' THEN v_rate_pct / 100 ELSE 0 END;
    -- Question 8: an edit works the offers out again from the order's own
    -- snapshot (the rules as they were when it was made, even if an offer has
    -- since changed or been deleted), on the new lines; less any the staff
    -- removes now. An order with no snapshot (older, or from a quote) takes none.
    SELECT coalesce(jsonb_agg(a->'rule' ORDER BY n), '[]'::jsonb) INTO v_snapshot
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_order.applied_offers) = 'array' THEN v_order.applied_offers ELSE '[]'::jsonb END)
           WITH ORDINALITY AS t(a, n)
     WHERE jsonb_typeof(a->'rule') = 'object';
    v_offers := public.app_offers_pick(v_snapshot, v_changes->'excluded_offers');
    v_removed := public.app_offers_removed_note(v_snapshot, v_changes->'excluded_offers');
    SELECT price_level IS NOT DISTINCT FROM 'wholesale' INTO v_wholesale
      FROM public.customers WHERE id = v_order.customer_id AND tenant_id = v_tenant;
    v_offres := public.app_offers_apply(v_offers,
      (SELECT coalesce(jsonb_agg(jsonb_build_object(
                'kind', CASE WHEN NULLIF(x->>'service_id', '') IS NOT NULL THEN 'service' ELSE 'tailoring' END,
                'price', COALESCE(NULLIF(x->>'price', '')::numeric, 0),
                'quantity', COALESCE(NULLIF(x->>'quantity', '')::numeric, 0),
                'garmentType', x->>'garment_type', 'itemId', NULLIF(x->>'service_id', ''),
                'wholesale', COALESCE(v_wholesale, false)) ORDER BY o), '[]'::jsonb)
         FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(x, o)));

    v_doc := public.app_tax_document(
      (SELECT coalesce(jsonb_agg(jsonb_build_object(
                'price', COALESCE(NULLIF(x->>'price', '')::numeric, 0),
                'quantity', COALESCE(NULLIF(x->>'quantity', '')::numeric, 0),
                'taxType', v_tax_type,
                'offerDiscount', v_offres->'lineDiscounts'->((o - 1)::int)) ORDER BY o), '[]'::jsonb)
         FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(x, o)),
      v_rate, 'fixed', COALESCE(v_discount, 0), public.app_max_discount_percent());
    v_total := (v_doc->>'total')::numeric;

    IF v_total < COALESCE(v_order.paid_amount, 0) THEN
      RAISE EXCEPTION 'الإجمالي الجديد (%) أقل مما دُفع (%)', v_total, v_order.paid_amount USING ERRCODE = '22023';
    END IF;
    IF v_total IS DISTINCT FROM v_order.total_amount AND (v_reason IS NULL OR length(v_reason) < 3) THEN
      RAISE EXCEPTION 'تغيير مبلغ الطلب يحتاج سبباً' USING ERRCODE = '22023';
    END IF;

    -- The order's measurements as they were taken (not the customer's current ones).
    SELECT measurements INTO v_measure FROM public.order_items WHERE order_id = p_order_id AND type = 'custom' ORDER BY created_at, id LIMIT 1;
    DELETE FROM public.order_items WHERE order_id = p_order_id;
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
        SELECT v_tenant, p_order_id, 'ready_made', i.id, i.name,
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
      INSERT INTO public.order_items (
        tenant_id, order_id, type, name, garment_type, fabric, fabric_id,
        quantity, price, consumed_meters, status, status_key,
        collar_type, cuff_type, pocket_type, chest_style, shoulder_style, cutting_type,
        collar_padding, closure_type, closure_visibility,
        additions, embroidery, attributes, measurements,
        tax_type, line_net, line_tax, line_discount, offer_discount, offer_id
      ) VALUES (
        v_tenant, p_order_id, 'custom', v_item->>'garment_type', v_item->>'garment_type',
        NULLIF(v_item->>'fabric', ''), v_fabric_id,
        (v_item->>'quantity')::numeric, COALESCE(NULLIF(v_item->>'price', '')::numeric, 0),
        CASE WHEN v_fabric_id IS NULL THEN 0 ELSE COALESCE(NULLIF(v_item->>'consumed_meters', '')::numeric, 0) END,
        v_order.status, v_order.status_key,
        NULLIF(v_item->>'collar_type', ''), NULLIF(v_item->>'cuff_type', ''),
        NULLIF(v_item->>'pocket_type', ''), NULLIF(v_item->>'chest_style', ''),
        NULLIF(v_item->>'shoulder_style', ''), NULLIF(v_item->>'cutting_type', ''),
        NULLIF(v_item->>'collar_padding', '')::collar_padding,
        NULLIF(v_item->>'closure_type', '')::closure_type,
        NULLIF(v_item->>'closure_visibility', '')::closure_visibility,
        NULLIF(v_item->>'additions', ''), NULLIF(v_item->>'embroidery', ''),
        CASE WHEN jsonb_typeof(v_item->'attributes') = 'object' THEN v_item->'attributes' ELSE '{}'::jsonb END,
        COALESCE(CASE WHEN jsonb_typeof(v_item->'measurements') = 'object' THEN v_item->'measurements' END, v_measure, '{}'::jsonb),
        v_doc->'lines'->(v_idx - 1)->>'taxType',
        (v_doc->'lines'->(v_idx - 1)->>'netAfter')::numeric,
        (v_doc->'lines'->(v_idx - 1)->>'taxAfter')::numeric,
        (v_doc->'lines'->(v_idx - 1)->>'discount')::numeric,
        COALESCE((v_offres->'lineDiscounts'->>(v_idx - 1))::numeric, 0),
        NULLIF(v_offres->'lineOfferIds'->>(v_idx - 1), '')::uuid
      );
    END LOOP;

    UPDATE public.orders
       SET total_amount = v_total, tax_amount = (v_doc->>'tax')::numeric,
           discount_amount = (v_doc->>'discountGross')::numeric, tax_rate = v_rate,
           offer_discount_amount = COALESCE((v_doc->>'offerDiscountGross')::numeric, 0),
           applied_offers = public.app_offers_snapshot(v_offers, v_offres)
     WHERE id = p_order_id;
    IF v_removed IS NOT NULL THEN
      v_notes := v_notes || v_removed;
    END IF;
    v_notes := v_notes || ('الأصناف' || CASE WHEN v_total IS DISTINCT FROM v_order.total_amount
                             THEN ' — الإجمالي من ' || v_order.total_amount::text || ' إلى ' || v_total::text ELSE '' END);
  END IF;

  IF array_length(v_notes, 1) IS NULL THEN
    RETURN jsonb_build_object('order_id', p_order_id, 'changed', '[]'::jsonb);
  END IF;

  INSERT INTO public.order_history (tenant_id, order_id, status, notes, updated_by_staff, updated_by_name)
  VALUES (v_tenant, p_order_id, v_order.status,
          'تعديل: ' || array_to_string(v_notes, '، ') || COALESCE(' — السبب: ' || v_reason, ''),
          v_staff, COALESCE(v_staff_name, 'System'));

  v_result := jsonb_build_object('order_id', p_order_id, 'changed', to_jsonb(v_notes),
    'total', (SELECT total_amount FROM public.orders WHERE id = p_order_id));
  INSERT INTO public.stock_operations (operation_id, tenant_id, kind, result)
  VALUES (v_op_key, v_tenant, 'update_tailoring_order', v_result);
  RETURN v_result;
END;
$function$;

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
                       'history_note', 'من عرض السعر رقم ' || q.quote_number,
                       -- seen-promotional-offers-task.md, question 7: the quote's price stands; no offer on top.
                       'no_offers', true),
    v_items);
  UPDATE public.quotes SET status = 'converted', order_id = p_operation_id, updated_at = now() WHERE id = q.id;
  -- Round 5 M3: the measurement visit booked from the quote belongs to the order now.
  UPDATE public.appointments SET order_id = p_operation_id
   WHERE id = q.appointment_id AND tenant_id = v_tenant AND order_id IS NULL;
  RETURN v_result;
END $function$;
