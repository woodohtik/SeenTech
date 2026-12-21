-- seen-split-payment-task.md, phase 3: «نقدي + شبكة» at the till and in a quote's deposit.
--
-- 1. app_check_payment_parts(jsonb), new: record_order_payment_split's rules for the parts of one payment
--    (record_order_payment_split itself is not touched).
-- 2. create_pos_sale, from its snapshot: an optional p_order->'payment_parts'. They add up to paid_amount to the
--    halala; a payments row for each, on the same shift and invoice; the order's way is the larger part's
--    (equal: cash), unless the sale is on credit ('partial'). Without the key, as before -- sales queued offline
--    by an older build sync as they were. Lines changed, none removed: the order's payment_method is
--    COALESCE(the larger part's way, what was sent); the payment's `IF v_paid_amount > 0` is now the ELSIF after
--    the parts' own insert.
-- 3. convert_quote_to_order, from its snapshot: a sixth argument, p_payment_parts jsonb DEFAULT NULL, handed to
--    create_tailoring_order as payment_parts (which checks them, phase 1). The five-argument function is dropped
--    first so a call by name (PostgREST, the app before this phase) finds one function, never two.
-- Nothing is deleted from any table. Rollback: supabase/rollbacks/20270305_split_payment_pos_quote.down.sql.

CREATE OR REPLACE FUNCTION public.app_check_payment_parts(p_parts jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
-- The parts of one payment, by record_order_payment_split's rules: from one part to three, each above zero
-- (a JSON number, to the halala), each a different way of cash, network or bank transfer. Returns them as
-- [{method, amount, note}]; anything else raises 22023. Used by create_pos_sale (seen-split-payment-task.md, phase 3).
DECLARE
  v_n       int;
  v_i       int;
  v_part    jsonb;
  v_method  text;
  v_amount  numeric;
  v_methods text[] := '{}';
  v_out     jsonb := '[]'::jsonb;
BEGIN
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
    v_out := v_out || jsonb_build_object('method', v_method, 'amount', v_amount, 'note', NULLIF(v_part ->> 'note', ''));
  END LOOP;
  RETURN v_out;
END $function$;

REVOKE ALL ON FUNCTION public.app_check_payment_parts(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_check_payment_parts(jsonb) TO authenticated, service_role;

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
  -- seen-split-payment-task.md, phase 3: what is paid now, in parts (cash + network).
  v_parts               jsonb;
  v_parts_sum           numeric := 0;
  v_pay_method          text;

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
     AND COALESCE(v_seller_name, '') = '' THEN
    RAISE EXCEPTION 'أكمل الاسم التجاري في الإعدادات قبل إصدار أي فاتورة'
      USING ERRCODE = '22023';
  END IF;

  -- (b2b) seen-b2b-tax-invoice-official-task.md, Q2 and Q5: a tax invoice for a
  -- business needs the shop's valid VAT number, and the buyer's valid VAT number
  -- and national address, as the invoice's own notes carry them.
  IF v_buyer_trn IS NOT NULL THEN
    PERFORM public.app_check_b2b_invoice(v_seller_trn, v_buyer_trn, public.app_invoice_notes_meta(p_invoice->>'notes')->'b2b_address');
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

  -- seen-split-payment-task.md, phase 3: what is paid now in parts, by record_order_payment_split's rules
  -- (app_check_payment_parts), adding up to it to the halala. The order's way is the larger part's (equal: cash),
  -- unless the sale is on credit ('partial', which describes the order). Without payment_parts: as before.
  IF jsonb_typeof(p_order->'payment_parts') = 'array' AND v_paid_amount > 0 THEN
    v_parts := public.app_check_payment_parts(p_order->'payment_parts');
    SELECT COALESCE(sum((x->>'amount')::numeric), 0) INTO v_parts_sum FROM jsonb_array_elements(v_parts) x;
    IF round(v_parts_sum, 2) <> round(v_paid_amount, 2) THEN
      RAISE EXCEPTION 'مجموع أجزاء الدفعة (%) لا يساوي المبلغ المدفوع (%)', v_parts_sum, v_paid_amount
        USING ERRCODE = '22023';
    END IF;
    IF p_order->>'payment_method' IS DISTINCT FROM 'partial' THEN
      SELECT x->>'method' INTO v_pay_method FROM jsonb_array_elements(v_parts) x
       ORDER BY (x->>'amount')::numeric DESC, (x->>'method' = 'cash') DESC LIMIT 1;
    END IF;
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
    COALESCE(v_pay_method, p_order->>'payment_method')::payment_method,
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

  IF v_paid_amount > 0 AND v_parts IS NOT NULL THEN
    -- A row for each part, on the same shift and invoice (seen-split-payment-task.md, phase 3).
    INSERT INTO public.payments (tenant_id, order_id, invoice_id, shift_id, amount, method, received_by, notes)
    SELECT v_tenant, v_order_id, v_invoice_id, v_shift, (x->>'amount')::numeric, (x->>'method')::payment_method,
           v_staff, COALESCE(NULLIF(x->>'note', ''), 'بيع نقطة البيع')
      FROM jsonb_array_elements(v_parts) x;
  ELSIF v_paid_amount > 0 THEN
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

REVOKE ALL ON FUNCTION public.create_pos_sale(uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_pos_sale(uuid, jsonb, jsonb, jsonb) TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.convert_quote_to_order(uuid, uuid, numeric, timestamp with time zone, text);

CREATE OR REPLACE FUNCTION public.convert_quote_to_order(p_quote_id uuid, p_operation_id uuid, p_paid numeric, p_delivery_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_payment_method text DEFAULT NULL::text, p_payment_parts jsonb DEFAULT NULL::jsonb)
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
                       'no_offers', true)
      -- seen-split-payment-task.md, phase 3: the deposit in parts; create_tailoring_order checks them.
      || CASE WHEN jsonb_typeof(p_payment_parts) = 'array' THEN jsonb_build_object('payment_parts', p_payment_parts) ELSE '{}'::jsonb END,
    v_items);
  UPDATE public.quotes SET status = 'converted', order_id = p_operation_id, updated_at = now() WHERE id = q.id;
  -- Round 5 M3: the measurement visit booked from the quote belongs to the order now.
  UPDATE public.appointments SET order_id = p_operation_id
   WHERE id = q.appointment_id AND tenant_id = v_tenant AND order_id IS NULL;
  RETURN v_result;
END $function$;

REVOKE ALL ON FUNCTION public.convert_quote_to_order(uuid, uuid, numeric, timestamp with time zone, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_quote_to_order(uuid, uuid, numeric, timestamp with time zone, text, jsonb) TO authenticated, service_role;
