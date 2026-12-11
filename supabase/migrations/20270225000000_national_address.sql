-- seen-b2b-tax-invoice-official-task.md, phases 1 and 3: the national address, the
-- commercial register and the bank, and the checks before a tax invoice for a
-- business (a standard invoice) is issued.
--
--  1. customers: cr_number, national_address. tenants: national_address, iban,
--     bank_name. The old fields (tenants.address/city/postal_code,
--     customers.styles address/city) stay; the app reads them as a first draft
--     while national_address is empty. Nothing is deleted or rewritten.
--  2. Helpers: app_is_valid_saudi_vat (15 digits, starting and ending with 3),
--     app_national_address_complete (building, street, district, city, postal
--     code), app_invoice_notes_meta (the invoice notes' JSON), and
--     app_check_b2b_invoice (Q2, Q5).
--  3. The owner's allow-list takes the three new tenants columns.
--  4. create_pos_sale and issue_tax_invoice_for_order call the check for a
--     business buyer; the later issue keeps the buyer's details with the invoice.
-- Every function here starts from its file in supabase/schema/functions/; only the
-- lines marked (b2b) are new. No line of them is removed.

-- 1. The columns.
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS cr_number text,
  ADD COLUMN IF NOT EXISTS national_address jsonb;
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS national_address jsonb,
  ADD COLUMN IF NOT EXISTS iban text,
  ADD COLUMN IF NOT EXISTS bank_name text;

ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_national_address_object;
ALTER TABLE public.customers ADD CONSTRAINT customers_national_address_object
  CHECK (national_address IS NULL OR jsonb_typeof(national_address) = 'object');
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_national_address_object;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_national_address_object
  CHECK (national_address IS NULL OR jsonb_typeof(national_address) = 'object');
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_iban_saudi;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_iban_saudi
  CHECK (iban IS NULL OR iban = '' OR iban ~ '^SA[0-9]{22}$');

COMMENT ON COLUMN public.customers.national_address IS
  'Saudi national address: building_number, street, district, city, postal_code, additional_number, country (SA). seen-b2b-tax-invoice-official-task.md';
COMMENT ON COLUMN public.tenants.national_address IS
  'Saudi national address, as customers.national_address. seen-b2b-tax-invoice-official-task.md';

-- 2. The helpers. Plain (not definer) functions: they read nothing and write nothing.
CREATE OR REPLACE FUNCTION public.app_is_valid_saudi_vat(p_vat text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(btrim(p_vat) ~ '^3[0-9]{13}3$', false);
$function$;

CREATE OR REPLACE FUNCTION public.app_national_address_complete(p_address jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(jsonb_typeof(p_address) = 'object', false)
     AND COALESCE(btrim(p_address->>'building_number'), '') <> ''
     AND COALESCE(btrim(p_address->>'street'), '') <> ''
     AND COALESCE(btrim(p_address->>'district'), '') <> ''
     AND COALESCE(btrim(p_address->>'city'), '') <> ''
     AND COALESCE(btrim(p_address->>'postal_code'), '') <> '';
$function$;

-- The JSON after '__INVOICE_EXT_METADATA__:' in tax_invoices.notes (src/utils/b2bHelper.ts),
-- or an empty object for any other notes.
CREATE OR REPLACE FUNCTION public.app_invoice_notes_meta(p_notes text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_meta jsonb;
BEGIN
  IF p_notes IS NULL OR left(p_notes, 25) <> '__INVOICE_EXT_METADATA__:' THEN
    RETURN '{}'::jsonb;
  END IF;
  v_meta := substring(p_notes FROM 26)::jsonb;
  RETURN CASE WHEN jsonb_typeof(v_meta) = 'object' THEN v_meta ELSE '{}'::jsonb END;
EXCEPTION WHEN others THEN
  RETURN '{}'::jsonb;
END;
$function$;

-- Q5: no standard invoice under a wrong VAT number of the shop's own; Q2: none for a
-- buyer without a valid VAT number and a national address.
CREATE OR REPLACE FUNCTION public.app_check_b2b_invoice(p_seller_trn text, p_buyer_trn text, p_buyer_address jsonb)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.app_is_valid_saudi_vat(p_seller_trn) THEN
    RAISE EXCEPTION 'فاتورة المنشآت تحتاج رقمك الضريبي. أضفه من الإعدادات، أو أصدر فاتورة مبسطة'
      USING ERRCODE = '22023';
  END IF;
  IF NOT public.app_is_valid_saudi_vat(p_buyer_trn) THEN
    RAISE EXCEPTION 'الرقم الضريبي للمنشأة المشترية غير صحيح: 15 رقماً يبدأ وينتهي بـ 3'
      USING ERRCODE = '22023';
  END IF;
  IF NOT public.app_national_address_complete(p_buyer_address) THEN
    RAISE EXCEPTION 'أكمل بيانات المنشأة: العنوان الوطني للمشتري (المبنى، والشارع، والحي، والمدينة، والرمز البريدي)'
      USING ERRCODE = '22023';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.app_is_valid_saudi_vat(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.app_national_address_complete(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.app_invoice_notes_meta(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.app_check_b2b_invoice(text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_is_valid_saudi_vat(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_national_address_complete(jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_invoice_notes_meta(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_check_b2b_invoice(text, text, jsonb) TO authenticated, service_role;

-- 4. The owner's allow-list (from its snapshot; three lines added).
CREATE OR REPLACE FUNCTION public.tenants_no_self_billing_escalation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_allowed_new tenants;
BEGIN
  IF app_is_super_admin() OR current_user IN ('postgres', 'service_role') THEN
    RETURN NEW;
  END IF;

  -- Start from OLD, then overlay only the columns a self-edit may change.
  -- Anything else that differs between NEW and this constructed row means
  -- the caller touched a column outside the allow-list.
  v_allowed_new := OLD;
  v_allowed_new.name                := NEW.name;
  v_allowed_new.phone               := NEW.phone;
  v_allowed_new.address             := NEW.address;
  v_allowed_new.city                := NEW.city;
  v_allowed_new.postal_code         := NEW.postal_code;
  v_allowed_new.vat_number          := NEW.vat_number;
  v_allowed_new.commercial_register := NEW.commercial_register;
  -- (b2b) seen-b2b-tax-invoice-official-task.md, phase 1: the national address and the bank.
  v_allowed_new.national_address    := NEW.national_address;
  v_allowed_new.iban                := NEW.iban;
  v_allowed_new.bank_name           := NEW.bank_name;
  v_allowed_new.logo_url            := NEW.logo_url;
  v_allowed_new.default_layout      := NEW.default_layout;
  v_allowed_new.inventory_strategy  := NEW.inventory_strategy;
  v_allowed_new.is_tax_enabled      := NEW.is_tax_enabled;
  v_allowed_new.default_tax_rate    := NEW.default_tax_rate;
  v_allowed_new.tax_settings        := NEW.tax_settings;
  v_allowed_new.measurement_unit    := NEW.measurement_unit;
  v_allowed_new.vertical            := NEW.vertical;
  v_allowed_new.updated_at          := NEW.updated_at;

  IF v_allowed_new IS DISTINCT FROM NEW THEN
    RAISE EXCEPTION 'يمكن للمالك تعديل بيانات الملف التجاري فقط -- أي تعديل آخر (الباقة، حالة الاشتراك، التجربة، الحذف، الملكية) يتطلب مساراً إدارياً'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

-- 5. create_pos_sale (from its snapshot; the (b2b) block added).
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

-- 6. issue_tax_invoice_for_order (from its snapshot; the (b2b) lines added).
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
  v_buyer_company       text;  -- (b2b)
  v_buyer_cr            text;  -- (b2b)
  v_buyer_address       jsonb; -- (b2b)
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
  -- (b2b) the business buyer's name, CR and national address (seen-b2b-tax-invoice-official-task.md).
  IF v_order.customer_id IS NOT NULL THEN
    SELECT company_name, cr_number, national_address INTO v_buyer_company, v_buyer_cr, v_buyer_address
      FROM public.customers WHERE id = v_order.customer_id AND tenant_id = v_tenant;
  END IF;

  -- Same wall create_pos_sale already enforces: never issue a tax invoice
  -- under a blank/unconfigured seller identity.
  IF v_tax_enabled AND COALESCE(v_seller_name, '') = '' THEN
    RAISE EXCEPTION 'أكمل الاسم التجاري في الإعدادات قبل إصدار أي فاتورة'
      USING ERRCODE = '22023';
  END IF;

  -- (b2b) Q2 and Q5: the same checks as the POS sale.
  IF NULLIF(v_buyer_trn, '') IS NOT NULL THEN
    PERFORM public.app_check_b2b_invoice(v_seller_trn, v_buyer_trn, v_buyer_address);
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
  -- (b2b) the buyer as it is now, kept with the invoice so a reprint never changes.
  IF NULLIF(v_buyer_trn, '') IS NOT NULL THEN
    v_notes := '__INVOICE_EXT_METADATA__:' || (public.app_invoice_notes_meta(v_notes) || jsonb_strip_nulls(jsonb_build_object(
      'b2b_company_name', NULLIF(v_buyer_company, ''), 'b2b_cr', NULLIF(v_buyer_cr, ''), 'b2b_address', v_buyer_address)))::text;
  END IF;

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
