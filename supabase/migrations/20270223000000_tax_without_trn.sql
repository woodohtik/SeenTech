-- seen-simplified-invoice-no-trn-task.md (version 3), phase 1: the VAT number is
-- optional. The founder (10 December) cancelled M1/M6: tax is on by default, 15%,
-- and a shop without a VAT number issues a «فاتورة ضريبية مبسطة» with the tax
-- and the QR, its VAT number line left empty.
--
-- Functions redefined, each from its snapshot (supabase/schema/functions/, the
-- latest definition -- rule 3), the VAT-number condition the only change:
--   create_pos_sale              (20270208000001_offers_in_sales): the wall asks for the trade name only.
--   issue_tax_invoice_for_order  (20270219000000_invoice_on_first_payment): the same wall; the QR
--                                is built whenever tax is on, its field 2 empty without a number.
--   app_auto_issue_tax_invoice   (20270219000000_invoice_on_first_payment): issues without a number.
--   tenant_tax_rules             (20261230000000_tenant_tax_settings, P6): with no «enabled» written,
--                                tax follows tenants.is_tax_enabled, not «has a VAT number».
--   tenants_tax_settings_sync    (same): the same fallback; a written «enabled» always wins.
--   complete_onboarding          : a new shop starts with tax on, 15%, inclusive (Q2);
--                                it was on only with a VAT number.
--   zatca_stamp_document         (20270103000001_zatca_documents_at_issue): an invoice issued without
--                                the shop's number (and its credit notes) takes no ICV and is
--                                marked zatca_status 'no_trn', never sent (Q4).
-- Lines removed in sensitive functions: only «OR COALESCE(v_seller_trn, '') = ''» in
-- create_pos_sale and issue_tax_invoice_for_order (and «والرقم الضريبي» in their message),
-- and «AND COALESCE(v_seller_trn, '') <> ''» in the QR of issue_tax_invoice_for_order:
-- the founder's decision of 10 December is exactly that these no longer stop an invoice.
--
-- Data (Q1): every shop with tax off is turned on at 15% inclusive, so what the
-- customer pays does not change (115 = 100 + 15); its items priced exclusive (or with
-- no type, which counts as exclusive) become inclusive. Old orders, sales and invoices
-- are not touched. What was changed is kept in tax_without_trn_backup for the rollback
-- (supabase/rollbacks/20270223_tax_without_trn.down.sql).

BEGIN;

-- Q4's mark.
ALTER TABLE public.tax_invoices DROP CONSTRAINT IF EXISTS tax_invoices_zatca_status_check;
ALTER TABLE public.tax_invoices ADD CONSTRAINT tax_invoices_zatca_status_check
  CHECK (zatca_status IN ('not_applicable', 'pending', 'cleared', 'reported', 'rejected', 'no_trn'));
ALTER TABLE public.sales_returns DROP CONSTRAINT IF EXISTS sales_returns_zatca_status_check;
ALTER TABLE public.sales_returns ADD CONSTRAINT sales_returns_zatca_status_check
  CHECK (zatca_status IN ('not_applicable', 'pending', 'cleared', 'reported', 'rejected', 'no_trn'));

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
     AND COALESCE(v_seller_name, '') = '' THEN
    RAISE EXCEPTION 'أكمل الاسم التجاري في الإعدادات قبل إصدار أي فاتورة'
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

CREATE OR REPLACE FUNCTION public.issue_tax_invoice_for_order(p_operation_id uuid, p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant              uuid;
  v_staff               uuid;
  v_role                text;
  v_op_key              text;
  v_existing            jsonb;

  v_invoice_id          uuid;
  v_existing_number     text;

  v_order               RECORD;
  v_seller_name         text;
  v_seller_trn          text;
  v_buyer_trn           text;
  v_tax_enabled         boolean;

  v_subtotal            numeric;
  v_invoice_number      bigint;
  v_invoice_number_str  text;
  v_prev_hash           text;
  v_invoice_hash        text;
  v_qr_code             text;
  v_items_json          jsonb;
  v_notes               text;
  v_now                 timestamptz := now();
BEGIN
  IF p_operation_id IS NULL THEN
    RAISE EXCEPTION 'operation_id مطلوب لمنع تكرار إصدار الفاتورة' USING ERRCODE = '22023';
  END IF;

  v_tenant := public.app_current_tenant_id();
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_role := public.app_current_role();
  -- P4 (OPERATIONS-01): the automatic issue on delivery or full payment
  -- (app_auto_issue_tax_invoice) is the system's own act, not the employee's;
  -- it sets seen.auto_invoice for its own call only.
  IF current_setting('seen.auto_invoice', true) IS DISTINCT FROM 'on'
     AND NOT (public.app_has_permission('invoices.view') AND public.app_has_permission('reports.tax')) THEN
    RAISE EXCEPTION 'إصدار الفاتورة الضريبية يتطلب صلاحية الفواتير' USING ERRCODE = '42501';
  END IF;

  v_op_key := 'issue_tax_invoice_for_order:' || p_operation_id::text;
  SELECT result INTO v_existing FROM public.stock_operations
   WHERE operation_id = v_op_key AND tenant_id = v_tenant;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  SELECT * INTO v_order FROM public.orders
   WHERE id = p_order_id AND tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'لا يمكن إصدار فاتورة لطلب مُلغى' USING ERRCODE = '22023';
  END IF;

  -- Any amount received is enough (seen-order-invoice-partial-payment-task.md, Q1): the invoice is
  -- for the whole order and shows what is paid and what is left.
  IF v_order.status <> 'delivered' AND COALESCE(v_order.paid_amount, 0) <= 0
     AND round(COALESCE(v_order.total_amount, 0) - COALESCE(v_order.paid_amount, 0), 2) > 0 THEN
    RAISE EXCEPTION 'لا يمكن إصدار فاتورة لطلب لم يُدفع منه شيء ولم يُسلَّم' USING ERRCODE = '22023';
  END IF;

  -- Re-checked here, AFTER the order's own FOR UPDATE lock above (not
  -- just once before it): the lock serializes concurrent calls for the
  -- SAME order_id, so this is the check that actually prevents two
  -- concurrent "إصدار" clicks from both inserting an invoice -- the
  -- UNIQUE constraint added by this same migration is the backstop if a
  -- future write path misses this pattern entirely.
  SELECT id, invoice_number INTO v_invoice_id, v_existing_number
    FROM public.tax_invoices WHERE tenant_id = v_tenant AND order_id = p_order_id;
  IF v_invoice_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'invoice_id', v_invoice_id, 'invoice_number', v_existing_number,
      'already_existed', true, 'replayed', false
    );
  END IF;

  v_staff := public.app_current_staff_id();

  SELECT is_tax_enabled, name, vat_number INTO v_tax_enabled, v_seller_name, v_seller_trn
    FROM public.tenants WHERE id = v_tenant;
  v_tax_enabled := COALESCE(v_tax_enabled, false);

  IF v_order.customer_id IS NOT NULL THEN
    SELECT vat_number INTO v_buyer_trn FROM public.customers WHERE id = v_order.customer_id;
  END IF;

  -- Same wall create_pos_sale already enforces: never issue a tax invoice
  -- under a blank/unconfigured seller identity.
  IF v_tax_enabled AND COALESCE(v_seller_name, '') = '' THEN
    RAISE EXCEPTION 'أكمل الاسم التجاري في الإعدادات قبل إصدار أي فاتورة'
      USING ERRCODE = '22023';
  END IF;

  -- orders.total_amount/tax_amount are already the authoritative, final
  -- figures for this order (the same columns close_shift and
  -- record_order_payment already treat as such) -- subtotal is simply
  -- backed out of them, the same way create_pos_sale derives it from its
  -- own server-computed total/tax rather than a separately stored value.
  v_subtotal := round(COALESCE(v_order.total_amount, 0) - COALESCE(v_order.tax_amount, 0), 2);

  -- Same items shape POS.tsx's own cart mapping encodes (name, quantity,
  -- price, type) -- built from this order's actual order_items rows so a
  -- late-issued invoice shows the same lines a POS-checkout invoice would.
  SELECT jsonb_agg(jsonb_build_object(
           'name', COALESCE(oi.name, oi.garment_type, 'منتج'),
           'quantity', oi.quantity,
           'price', oi.price,
           'type', oi.type::text
         ) ORDER BY oi.created_at)
    INTO v_items_json
    FROM public.order_items oi
   WHERE oi.order_id = p_order_id AND oi.tenant_id = v_tenant;

  v_notes := '__INVOICE_EXT_METADATA__:' || jsonb_build_object(
    'items', COALESCE(v_items_json, '[]'::jsonb),
    'created_by', COALESCE((SELECT name FROM public.staff WHERE id = v_staff), 'Staff')
  )::text;

  v_invoice_number := public.allocate_tenant_invoice_number(v_tenant);
  v_invoice_number_str := 'INV-' || v_invoice_number::text;

  v_qr_code := CASE WHEN v_tax_enabled
    THEN public.zatca_qr_payload(v_seller_name, v_seller_trn, v_now, v_order.total_amount::text, v_order.tax_amount::text)
    ELSE NULL END;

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
      v_invoice_number_str || '|' || v_order.total_amount::text || '|' ||
      v_order.tax_amount::text || '|' || v_now::text,
      'sha256'
    ),
    'base64'
  );

  UPDATE public.zatca_invoice_chain_state
     SET last_invoice_hash = v_invoice_hash, last_invoice_id = p_order_id, updated_at = v_now
   WHERE tenant_id = v_tenant;

  INSERT INTO public.tax_invoices (
    tenant_id, order_id, invoice_number, customer_id, customer_name,
    subtotal, tax_rate, tax_amount, discount_amount, paid_amount, total_amount,
    vat_number, qr_payload, issued_at, created_at, status, notes,
    invoice_hash, previous_invoice_hash
  ) VALUES (
    v_tenant, p_order_id, v_invoice_number_str, v_order.customer_id, v_order.customer_name,
    v_subtotal, v_order.tax_rate, v_order.tax_amount, v_order.discount_amount,
    v_order.paid_amount, v_order.total_amount,
    v_buyer_trn, v_qr_code, v_now, v_now, 'issued', v_notes,
    v_invoice_hash, v_prev_hash
  ) RETURNING id INTO v_invoice_id;

  BEGIN
    INSERT INTO public.employee_activity_logs (tenant_id, staff_id, staff_name, action, details, occurred_at)
    VALUES (v_tenant, v_staff, COALESCE((SELECT name FROM public.staff WHERE id = v_staff), 'Staff'), 'create_invoice',
            'إصدار فاتورة متأخرة لطلب موجود رقم ' || COALESCE(v_order.order_number::text, '') ||
              ' بقيمة ' || v_order.total_amount::text, v_now);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  INSERT INTO public.stock_operations (operation_id, tenant_id, kind, result)
  VALUES (v_op_key, v_tenant, 'issue_tax_invoice_for_order', jsonb_build_object(
    'invoice_id', v_invoice_id, 'invoice_number', v_invoice_number_str, 'already_existed', false
  ));

  RETURN jsonb_build_object(
    'invoice_id', v_invoice_id, 'invoice_number', v_invoice_number_str,
    'already_existed', false, 'replayed', false
  );
END $function$;

CREATE OR REPLACE FUNCTION public.app_auto_issue_tax_invoice()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tax_on boolean;
  v_name   text;
  v_trn    text;
BEGIN
  IF NEW.kind IS DISTINCT FROM 'tailoring' OR NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;
  -- At the first amount received, at the delivery, or when it becomes fully paid
  -- (seen-order-invoice-partial-payment-task.md, Q1). A payment that raises what is paid
  -- counts as a first one for an order that still has no invoice (one paid in part before this).
  IF NOT ((NEW.status = 'delivered' AND OLD.status IS DISTINCT FROM 'delivered')
          OR (COALESCE(NEW.paid_amount, 0) > 0 AND COALESCE(NEW.paid_amount, 0) > COALESCE(OLD.paid_amount, 0))
          OR (round(COALESCE(NEW.total_amount, 0) - COALESCE(NEW.paid_amount, 0), 2) <= 0
              AND round(COALESCE(OLD.total_amount, 0) - COALESCE(OLD.paid_amount, 0), 2) > 0)) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.tax_invoices WHERE order_id = NEW.id) THEN
    RETURN NEW;
  END IF;
  SELECT is_tax_enabled, name, vat_number INTO v_tax_on, v_name, v_trn FROM public.tenants WHERE id = NEW.tenant_id;
  IF NOT COALESCE(v_tax_on, false) OR COALESCE(v_name, '') = '' THEN
    RETURN NEW;
  END IF;

  BEGIN
    PERFORM set_config('seen.auto_invoice', 'on', true);
    PERFORM public.issue_tax_invoice_for_order(gen_random_uuid(), NEW.id);
    PERFORM set_config('seen.auto_invoice', 'off', true);
  EXCEPTION WHEN others THEN
    PERFORM set_config('seen.auto_invoice', 'off', true);
    INSERT INTO public.order_history (tenant_id, order_id, status, notes, updated_by_name)
    VALUES (NEW.tenant_id, NEW.id, NEW.status, 'تعذّر إصدار الفاتورة الضريبية تلقائياً: ' || SQLERRM, 'System');
  END;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tenant_tax_rules(p_tenant_id uuid)
 RETURNS TABLE(enabled boolean, tax_type text, rate_pct numeric)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_settings jsonb;
  v_vat      text;
  v_on       boolean;
BEGIN
  SELECT coalesce(t.tax_settings, public.tax_settings_from_legacy(t.legacy_id)), t.vat_number, t.is_tax_enabled
    INTO v_settings, v_vat, v_on
    FROM public.tenants t WHERE t.id = p_tenant_id;
  IF v_settings IS NULL OR jsonb_typeof(v_settings) <> 'object' THEN
    enabled  := COALESCE(v_on, false);
    tax_type := 'exclusive';
    rate_pct := 15;
  ELSE
    enabled := COALESCE(
      (v_settings->>'enabled')::boolean,
      COALESCE(v_on, false)
    );
    tax_type := COALESCE(NULLIF(v_settings->>'tailoringTaxType', ''), 'exclusive');
    rate_pct := COALESCE(NULLIF(v_settings->>'vatRate', '')::numeric, 15);
    IF rate_pct = 0 THEN rate_pct := 15; END IF;
  END IF;
  RETURN NEXT;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tenants_tax_settings_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.tax_settings IS NULL THEN
      NEW.tax_settings := public.tax_settings_from_legacy(NEW.legacy_id);
    END IF;
  ELSIF NEW.tax_settings IS DISTINCT FROM OLD.tax_settings THEN
    NULL; -- the document itself changed: the columns follow, below
  ELSIF NEW.legacy_id IS DISTINCT FROM OLD.legacy_id THEN
    -- Only a document (written by an older app version) is settings; a real
    -- old id, or clearing the column, leaves the settings alone.
    IF NEW.legacy_id IS NULL OR NEW.legacy_id NOT LIKE '{%' THEN
      RETURN NEW;
    END IF;
    NEW.tax_settings := COALESCE(public.tax_settings_from_legacy(NEW.legacy_id), NEW.tax_settings);
  ELSIF NEW.is_tax_enabled IS DISTINCT FROM OLD.is_tax_enabled
     OR NEW.default_tax_rate IS DISTINCT FROM OLD.default_tax_rate THEN
    -- P6 (MONEY-18): the two columns changed on their own -- write them into
    -- tax_settings, so the sale (columns) and tailoring (tenant_tax_rules,
    -- from tax_settings) keep one answer.
    NEW.tax_settings := COALESCE(CASE WHEN jsonb_typeof(NEW.tax_settings) = 'object' THEN NEW.tax_settings END, '{}'::jsonb)
      || jsonb_build_object('enabled', COALESCE(NEW.is_tax_enabled, false),
                            'vatRate', COALESCE(NEW.default_tax_rate, 15));
  ELSE
    RETURN NEW;
  END IF;

  -- legacy_id never keeps a settings document: it is UNIQUE, and two shops
  -- with the same settings are not a conflict. (A text that starts like a
  -- document but could not be read stays: nothing took it.)
  IF NEW.legacy_id LIKE '{%' AND NEW.tax_settings IS NOT NULL THEN
    NEW.legacy_id := NULL;
  END IF;

  IF jsonb_typeof(NEW.tax_settings) = 'object' THEN
    NEW.is_tax_enabled := COALESCE(
      (NEW.tax_settings->>'enabled')::boolean,
      COALESCE(NEW.is_tax_enabled, false)
    );
    NEW.default_tax_rate := COALESCE(NULLIF(NULLIF(NEW.tax_settings->>'vatRate', '')::numeric, 0), 15);
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_onboarding(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid        text := auth.uid()::text;  -- the uid columns are text
  v_claims     jsonb := COALESCE(auth.jwt(), '{}'::jsonb);
  v_email      text := v_claims->>'email';
  v_owner_name text := COALESCE(NULLIF(btrim(v_claims->'user_metadata'->>'full_name'), ''), 'Owner');
  v_user_phone text := COALESCE(v_claims->>'phone', '');
  v_shop_name  text := btrim(COALESCE(p->>'shopName', ''));
  v_address    text := COALESCE(p->>'address', '');
  v_city       text := btrim(COALESCE(p->>'city', ''));
  v_phone      text := COALESCE(NULLIF(btrim(p->>'phone'), ''), v_user_phone);
  v_strategy   text := COALESCE(NULLIF(p->>'inventoryStrategy', ''), 'centralized');
  v_vat        text := btrim(COALESCE(p->>'taxNumber', ''));
  v_registered boolean := COALESCE(p->>'taxStatus', '') = 'registered' OR v_vat <> '';
  v_branch_name text := COALESCE(NULLIF(btrim(p->>'mainBranchName'), ''), 'الفرع الرئيسي');
  v_tenant     uuid;
  v_branch     uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '28000';
  END IF;
  IF length(v_shop_name) < 2 THEN
    RAISE EXCEPTION 'the shop needs a name' USING ERRCODE = '22023';
  END IF;
  -- M1: registered for VAT means a VAT number (15 digits).
  IF v_registered AND v_vat !~ '^\d{15}$' THEN
    RAISE EXCEPTION 'a shop registered for VAT needs its 15-digit VAT number' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.users (id, email, display_name, phone)
  VALUES (v_uid, v_email, v_owner_name, v_user_phone)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email, display_name = EXCLUDED.display_name, phone = EXCLUDED.phone;

  SELECT id INTO v_tenant FROM public.tenants WHERE owner_uid = v_uid ORDER BY created_at LIMIT 1;

  -- An account that reached the setup screen with no shop behind it: the
  -- shop, its branch and its owner are created here, as sign-up would have.
  IF v_tenant IS NULL THEN
    INSERT INTO public.tenants (name, owner_email, owner_uid, phone, status, plan_id, inventory_strategy)
    VALUES (v_shop_name, v_email, v_uid, v_user_phone, 'active', 'free', v_strategy::public.inventory_strategy)
    RETURNING id INTO v_tenant;
  END IF;

  UPDATE public.tenants
     SET name = v_shop_name,
         address = v_address,
         city = v_city,
         phone = v_phone,
         inventory_strategy = v_strategy::public.inventory_strategy,
         status = 'active',
         vat_number = v_vat,
         tax_settings = jsonb_build_object('enabled', true, 'vatRate', 15, 'tailoringTaxType', 'inclusive')
                        || COALESCE(CASE WHEN jsonb_typeof(tax_settings) = 'object' THEN tax_settings END, '{}'::jsonb),
         default_tax_rate = 15,
         logo_url = COALESCE(p->>'logoUrl', ''),
         default_layout = COALESCE(NULLIF(p->>'defaultLayout', ''), 'sidebar')::public.layout_mode,
         vertical = COALESCE(NULLIF(p->>'vertical', ''), 'mens_tailoring')
   WHERE id = v_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the shop could not be saved' USING ERRCODE = '42501';
  END IF;
  -- seen-remove-pos-mens-tailoring-task.md, phase 5: the modules a shop starts with follow
  -- its activity (a men's tailoring shop starts without the selling screen). First setup only.
  PERFORM public.app_apply_starting_modules();

  SELECT id INTO v_branch FROM public.branches WHERE tenant_id = v_tenant AND is_main LIMIT 1;
  IF v_branch IS NULL THEN
    INSERT INTO public.branches (tenant_id, name, location, phone, type, is_main)
    VALUES (v_tenant, v_branch_name, v_address, v_phone, 'store', true)
    RETURNING id INTO v_branch;
  ELSE
    UPDATE public.branches SET location = v_address, phone = v_phone WHERE id = v_branch;
  END IF;

  IF EXISTS (SELECT 1 FROM public.staff WHERE uid = v_uid) THEN
    -- M3: the branch and the PIN flag only; the owner keeps their own name.
    UPDATE public.staff SET branch_id = v_branch, must_change_pin = true
     WHERE tenant_id = v_tenant AND uid = v_uid;
  ELSE
    INSERT INTO public.staff (tenant_id, uid, name, email, phone, role, status, branch_id, must_change_pin)
    VALUES (v_tenant, v_uid, v_owner_name, v_email, v_user_phone, 'owner', 'active', v_branch, true);
  END IF;

  IF EXISTS (SELECT 1 FROM public.tailor_requests WHERE uid = v_uid) THEN
    UPDATE public.tailor_requests SET onboarding_step = 4 WHERE uid = v_uid;
  ELSE
    INSERT INTO public.tailor_requests (name, phone, email, uid, tenant_id, status, onboarding_step)
    VALUES (v_owner_name, v_user_phone, v_email, v_uid, v_tenant, 'approved', 4);
  END IF;

  RETURN v_tenant;
END;
$function$;

CREATE OR REPLACE FUNCTION public.zatca_stamp_document()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_inv   record;
  v_total numeric;
  v_tax   numeric;
  v_out   boolean;
BEGIN
  -- Q4: a document issued while the shop has no VAT number (and a credit note
  -- on one) never enters the ZATCA chain: no ICV, never sent, even after a
  -- number is added and ZATCA linked.
  IF TG_TABLE_NAME = 'tax_invoices' THEN
    v_out := NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = NEW.tenant_id AND COALESCE(btrim(vat_number), '') <> '');
  ELSE
    v_out := EXISTS (SELECT 1 FROM public.tax_invoices WHERE id = NEW.invoice_id AND zatca_status = 'no_trn');
  END IF;
  IF v_out THEN
    NEW.zatca_status := 'no_trn';
  ELSE
  INSERT INTO public.zatca_invoice_chain_state (tenant_id) VALUES (NEW.tenant_id) ON CONFLICT (tenant_id) DO NOTHING;
  UPDATE public.zatca_invoice_chain_state
     SET last_icv = last_icv + 1, updated_at = now()
   WHERE tenant_id = NEW.tenant_id
  RETURNING last_icv INTO NEW.icv;
  NEW.zatca_uuid := COALESCE(NEW.zatca_uuid, gen_random_uuid());
  END IF;

  IF TG_TABLE_NAME = 'tax_invoices' THEN
    NEW.issued_at := COALESCE(NEW.issued_at, now());
    IF NEW.lines IS NULL AND NEW.order_id IS NOT NULL THEN
      SELECT jsonb_agg(jsonb_build_object(
               'name', COALESCE(NULLIF(oi.name, ''), NULLIF(oi.garment_type, ''), 'منتج'),
               'quantity', oi.quantity, 'unit', oi.selected_unit, 'price', oi.price,
               'tax_type', oi.tax_type, 'net', oi.line_net, 'tax', oi.line_tax)
             ORDER BY oi.created_at, oi.id)
        INTO NEW.lines
        FROM public.order_items oi
       WHERE oi.order_id = NEW.order_id AND oi.tenant_id = NEW.tenant_id;
    END IF;
  ELSE
    -- A credit note is an amount: split it the way the original invoice was taxed.
    SELECT total_amount, tax_amount, tax_rate INTO v_inv FROM public.tax_invoices WHERE id = NEW.invoice_id;
    v_total := COALESCE(NEW.total_amount, NEW.refunded_amount, 0);
    v_tax := CASE WHEN COALESCE(v_inv.total_amount, 0) > 0
                  THEN round(v_total * COALESCE(v_inv.tax_amount, 0) / v_inv.total_amount, 2) ELSE 0 END;
    NEW.lines := COALESCE(NEW.lines, jsonb_build_array(jsonb_build_object(
      'name', COALESCE(NULLIF(NEW.reason, ''), 'مرتجع'), 'quantity', 1,
      'tax_type', CASE WHEN v_tax > 0 THEN 'exclusive' ELSE 'exempt' END,
      'net', v_total - v_tax, 'tax', v_tax)));
  END IF;
  RETURN NEW;
END;
$function$;

-- Q2: a new shop starts with tax on.
ALTER TABLE public.tenants ALTER COLUMN is_tax_enabled SET DEFAULT true;

-- Q1: the shops with tax off, turned on without changing a price.
CREATE TABLE IF NOT EXISTS public.tax_without_trn_backup (
  kind        text NOT NULL CHECK (kind IN ('tenant', 'item')),
  id          uuid NOT NULL,
  tenant_id   uuid NOT NULL,
  before      jsonb NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, id)
);
ALTER TABLE public.tax_without_trn_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tax_without_trn_backup FROM PUBLIC, anon, authenticated;

DO $tax$
DECLARE
  v_shops int;
  v_items int;
BEGIN
  INSERT INTO public.tax_without_trn_backup (kind, id, tenant_id, before)
  SELECT 'tenant', t.id, t.id, jsonb_build_object('is_tax_enabled', t.is_tax_enabled, 'default_tax_rate', t.default_tax_rate, 'tax_settings', t.tax_settings)
    FROM public.tenants t
   WHERE NOT COALESCE(t.is_tax_enabled, false)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_shops = ROW_COUNT;

  INSERT INTO public.tax_without_trn_backup (kind, id, tenant_id, before)
  SELECT 'item', i.id, i.tenant_id, jsonb_build_object('tax_type', i.tax_type)
    FROM public.inventory_items i
    JOIN public.tax_without_trn_backup b ON b.kind = 'tenant' AND b.id = i.tenant_id
   WHERE COALESCE(i.tax_type, 'exclusive') = 'exclusive'
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_items = ROW_COUNT;

  UPDATE public.tenants t
     SET tax_settings = COALESCE(CASE WHEN jsonb_typeof(t.tax_settings) = 'object' THEN t.tax_settings END, '{}'::jsonb)
                        || '{"enabled": true, "vatRate": 15, "tailoringTaxType": "inclusive"}'::jsonb,
         is_tax_enabled = true,
         default_tax_rate = 15
   WHERE t.id IN (SELECT id FROM public.tax_without_trn_backup WHERE kind = 'tenant');

  UPDATE public.inventory_items i
     SET tax_type = 'inclusive'
   WHERE i.id IN (SELECT id FROM public.tax_without_trn_backup WHERE kind = 'item');

  RAISE NOTICE 'tax_without_trn: % shops turned on at 15%% inclusive, % items now inclusive', v_shops, v_items;
END
$tax$;

COMMIT;
