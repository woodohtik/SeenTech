-- seen-open-verticals-task.md, wave 1 (fabric stores item 2, question 5's
-- default): roll tracking, optional per cloth («تتبع الطاقات»).
--
--   * inventory_items.track_rolls; public.stock_rolls -- a roll's cloth and
--     colour, branch, own barcode (internal EAN-13 from 2), its metres when
--     received and what is left, when it came and from which purchase order.
--   * The metre balance stays the stock. Rolls follow it and never block a
--     sale: what a sale takes comes off the scanned roll, else the oldest
--     (app_take_from_rolls), as far as the rolls go.
--   * confirm_purchase_order (from its snapshot): a received line of a cloth
--     that tracks rolls makes a roll per unit (a 50 m roll x 2 = two rolls).
--     Added: one PERFORM after the stock movement; nothing removed.
--   * create_pos_sale (from its snapshot): after a line's stock movement,
--     one PERFORM app_take_from_rolls (inside the same block, so a stock
--     conflict skips it with the movement). Nothing removed.
--   * add_stock_roll: the owner records a roll already in stock (no change
--     to the balance).
--   * Staff read the rolls (RLS); only these functions write them.
--
-- Test: supabase/tests/stock_rolls_test.sql
-- Rollback: supabase/rollbacks/20270124_stock_rolls.down.sql

ALTER TABLE public.inventory_items ADD COLUMN IF NOT EXISTS track_rolls boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.stock_rolls (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  item_id           uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  variant_id        uuid REFERENCES public.inventory_variants(id) ON DELETE CASCADE,
  branch_id         uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  barcode           text NOT NULL,
  original_meters   numeric NOT NULL CHECK (original_meters > 0 AND original_meters <= 10000),
  remaining_meters  numeric NOT NULL CHECK (remaining_meters >= 0),
  received_at       timestamptz NOT NULL DEFAULT clock_timestamp(),
  purchase_order_id uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, barcode),
  CHECK (remaining_meters <= original_meters)
);
CREATE INDEX IF NOT EXISTS stock_rolls_item_idx ON public.stock_rolls (tenant_id, item_id, variant_id, branch_id, received_at);

ALTER TABLE public.stock_rolls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_rolls FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS stock_rolls_read ON public.stock_rolls;
CREATE POLICY stock_rolls_read ON public.stock_rolls FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
GRANT SELECT ON public.stock_rolls TO authenticated;

-- An internal EAN-13: "2" + 11 random digits + the check digit (as lib/barcode.ts).
CREATE OR REPLACE FUNCTION public.app_internal_ean13()
RETURNS text LANGUAGE plpgsql VOLATILE SET search_path = public AS $$
DECLARE
  v text := '2';
  s int := 0;
  i int;
BEGIN
  FOR i IN 1..11 LOOP v := v || floor(random() * 10)::int::text; END LOOP;
  FOR i IN 1..12 LOOP
    s := s + substr(v, i, 1)::int * CASE WHEN i % 2 = 0 THEN 3 ELSE 1 END;
  END LOOP;
  RETURN v || ((10 - s % 10) % 10)::text;
END $$;

-- One roll, with a barcode no other roll of the shop has.
CREATE OR REPLACE FUNCTION public.app_new_roll(p_tenant uuid, p_branch uuid, p_item uuid, p_variant uuid, p_meters numeric, p_po uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid;
  v_try int := 0;
BEGIN
  LOOP
    BEGIN
      INSERT INTO public.stock_rolls (tenant_id, item_id, variant_id, branch_id, barcode, original_meters, remaining_meters, purchase_order_id)
      VALUES (p_tenant, p_item, p_variant, p_branch, public.app_internal_ean13(), p_meters, p_meters, p_po)
      RETURNING id INTO v_id;
      RETURN v_id;
    EXCEPTION WHEN unique_violation THEN
      v_try := v_try + 1;
      IF v_try > 5 THEN RAISE; END IF;
    END;
  END LOOP;
END $$;

-- A received purchase line: a roll per unit (its metres), the rest as one roll.
CREATE OR REPLACE FUNCTION public.app_rolls_from_receipt(p_tenant uuid, p_branch uuid, p_item uuid, p_variant uuid,
  p_units numeric, p_per_unit numeric, p_meters numeric, p_po uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_per numeric := COALESCE(NULLIF(p_per_unit, 0), 1);
  v_n int := 0;
  v_left numeric;
  i int;
BEGIN
  IF p_meters IS NULL OR p_meters <= 0 THEN RETURN 0; END IF;
  PERFORM 1 FROM public.inventory_items WHERE id = p_item AND tenant_id = p_tenant AND track_rolls;
  IF NOT FOUND THEN RETURN 0; END IF;
  IF v_per > 1 THEN
    v_n := LEAST(floor(COALESCE(p_units, 0))::int, floor(p_meters / v_per)::int, 500);
    FOR i IN 1..v_n LOOP PERFORM public.app_new_roll(p_tenant, p_branch, p_item, p_variant, v_per, p_po); END LOOP;
    v_left := p_meters - v_n * v_per;
    IF v_left > 0 THEN PERFORM public.app_new_roll(p_tenant, p_branch, p_item, p_variant, v_left, p_po); v_n := v_n + 1; END IF;
  ELSE
    PERFORM public.app_new_roll(p_tenant, p_branch, p_item, p_variant, p_meters, p_po);
    v_n := 1;
  END IF;
  RETURN v_n;
END $$;

-- A sale's metres off the rolls: the scanned one first, then the oldest.
-- Never raises for the rolls' sake -- the balance is the stock.
CREATE OR REPLACE FUNCTION public.app_take_from_rolls(p_tenant uuid, p_branch uuid, p_item uuid, p_variant uuid, p_meters numeric, p_roll text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_left numeric := COALESCE(p_meters, 0);
  v_roll uuid;
  r record;
  v_take numeric;
BEGIN
  IF v_left <= 0 THEN RETURN 0; END IF;
  PERFORM 1 FROM public.inventory_items WHERE id = p_item AND tenant_id = p_tenant AND track_rolls;
  IF NOT FOUND THEN RETURN v_left; END IF;
  BEGIN
    v_roll := NULLIF(p_roll, '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    v_roll := NULL;
  END;
  FOR r IN
    SELECT id, remaining_meters FROM public.stock_rolls
     WHERE tenant_id = p_tenant AND item_id = p_item AND variant_id IS NOT DISTINCT FROM p_variant
       AND branch_id = p_branch AND remaining_meters > 0
     ORDER BY (id = v_roll) DESC, received_at, id
     FOR UPDATE
  LOOP
    EXIT WHEN v_left <= 0;
    v_take := LEAST(r.remaining_meters, v_left);
    UPDATE public.stock_rolls SET remaining_meters = remaining_meters - v_take WHERE id = r.id;
    v_left := v_left - v_take;
  END LOOP;
  RETURN v_left;
END $$;

-- The owner records a roll already in stock: tracking only, the balance stays.
CREATE OR REPLACE FUNCTION public.add_stock_roll(p_item_id uuid, p_variant_id uuid, p_meters numeric)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_branch uuid;
  v_strategy text;
BEGIN
  IF v_tenant IS NULL OR NOT public.app_has_permission('inventory.edit') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_meters IS NULL OR p_meters <= 0 OR p_meters > 10000 THEN
    RAISE EXCEPTION 'طول الطاقة غير صالح' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM public.inventory_items WHERE id = p_item_id AND tenant_id = v_tenant AND track_rolls;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_variant_id IS NOT NULL THEN
    PERFORM 1 FROM public.inventory_variants WHERE id = p_variant_id AND item_id = p_item_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  END IF;
  -- The branch, as the sale resolves it.
  SELECT inventory_strategy INTO v_strategy FROM public.tenants WHERE id = v_tenant;
  IF COALESCE(v_strategy, 'centralized') = 'centralized' THEN
    SELECT id INTO v_branch FROM public.branches WHERE tenant_id = v_tenant AND is_main = true LIMIT 1;
  ELSE
    SELECT branch_id INTO v_branch FROM public.staff WHERE id = public.app_current_staff_id();
  END IF;
  IF v_branch IS NULL THEN
    RAISE EXCEPTION 'لم يُحدَّد فرع للطاقة' USING ERRCODE = '22023';
  END IF;
  RETURN public.app_new_roll(v_tenant, v_branch, p_item_id, p_variant_id, p_meters, NULL);
END $$;

REVOKE ALL ON FUNCTION public.app_internal_ean13() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_new_roll(uuid, uuid, uuid, uuid, numeric, uuid) FROM PUBLIC, authenticated, anon;
REVOKE ALL ON FUNCTION public.app_rolls_from_receipt(uuid, uuid, uuid, uuid, numeric, numeric, numeric, uuid) FROM PUBLIC, authenticated, anon;
REVOKE ALL ON FUNCTION public.app_take_from_rolls(uuid, uuid, uuid, uuid, numeric, text) FROM PUBLIC, authenticated, anon;
REVOKE ALL ON FUNCTION public.add_stock_roll(uuid, uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_stock_roll(uuid, uuid, numeric) TO authenticated;

CREATE OR REPLACE FUNCTION public.confirm_purchase_order(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant          uuid;
  v_order           RECORD;
  v_item            RECORD;
  v_order_type      text;
  v_target_status   purchase_order_status;
  v_branch_id       uuid;
  v_item_delta      numeric;
  v_balance_delta   numeric;
  v_new_balance     numeric;
  v_cost            numeric;
  v_old_cost        numeric;
  v_desc            text;
  v_meta            jsonb;
  v_can_edit_cost   boolean;
  v_cost_updated    int := 0;
  v_cost_skipped    int := 0;
BEGIN
  v_tenant := public.app_current_tenant_id();
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  -- S-14: confirming a purchase moves stock: suppliers and purchasing only.
  IF NOT coalesce(app_has_permission('suppliers.manage'), false) THEN
    RAISE EXCEPTION 'لا تملك صلاحية اعتماد سندات الشراء' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order
    FROM public.purchase_orders
   WHERE id = p_order_id AND tenant_id = v_tenant
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'سند الشراء غير موجود أو لا ينتمي لهذا المستأجر' USING ERRCODE = '42501';
  END IF;

  IF v_order.status IN ('received', 'returned') THEN
    RETURN jsonb_build_object('purchase_order_id', p_order_id, 'status', v_order.status, 'replayed', true);
  END IF;

  v_order_type    := CASE WHEN v_order.po_number LIKE 'RET%' THEN 'return' ELSE 'purchase' END;
  v_target_status := CASE WHEN v_order_type = 'purchase' THEN 'received' ELSE 'returned' END;

  v_branch_id := v_order.branch_id;
  IF v_branch_id IS NULL THEN
    SELECT id INTO v_branch_id FROM public.branches WHERE tenant_id = v_tenant LIMIT 1;
  END IF;
  IF v_branch_id IS NULL THEN
    RAISE EXCEPTION 'لا يوجد فرع لتسجيل حركة المخزون عليه' USING ERRCODE = '22023';
  END IF;

  v_can_edit_cost := coalesce(app_has_permission('inventory.edit'), false);

  FOR v_item IN
    SELECT * FROM public.purchase_order_items WHERE purchase_order_id = p_order_id
  LOOP
    CONTINUE WHEN v_item.item_id IS NULL;

    -- seen-product-variants-barcode-po-price-task.md, phase 4: a purchase
    -- line marked "update the product's price" sets the product's cost --
    -- per base unit (a roll's price / its metres), in the description
    -- metadata where the app keeps it. Never from a return; only with
    -- inventory.edit (otherwise the order still goes through, counted in
    -- cost_not_updated). The selling price is never touched.
    IF v_order_type = 'purchase' AND v_item.update_item_cost THEN
      IF NOT v_can_edit_cost THEN
        v_cost_skipped := v_cost_skipped + 1;
      ELSE
        v_cost := round(v_item.price_per_unit / NULLIF(COALESCE(v_item.conversion_rate, 1), 0), 4);
        SELECT description INTO v_desc FROM public.inventory_items
         WHERE id = v_item.item_id AND tenant_id = v_tenant FOR UPDATE;
        v_meta := NULL;
        IF left(COALESCE(v_desc, ''), 23) = '__INVENTORY_METADATA__:' THEN
          BEGIN
            v_meta := substring(v_desc from 24)::jsonb;
          EXCEPTION WHEN others THEN
            v_meta := NULL;
          END;
        END IF;
        IF v_meta IS NULL THEN
          v_meta := jsonb_build_object('costPrice', 0, 'taxType', 'exclusive', 'originalDescription', COALESCE(v_desc, ''));
        END IF;
        v_old_cost := COALESCE((v_meta ->> 'costPrice')::numeric, 0);
        IF v_cost IS NOT NULL AND v_cost >= 0 AND v_cost <> v_old_cost THEN
          UPDATE public.inventory_items
             SET description = '__INVENTORY_METADATA__:' || jsonb_set(v_meta, '{costPrice}', to_jsonb(v_cost))::text,
                 updated_at = now()
           WHERE id = v_item.item_id AND tenant_id = v_tenant;
          INSERT INTO public.audit_logs (tenant_id, action, type, details, metadata)
          VALUES (v_tenant, 'inventory.cost_from_purchase_order', 'system',
                  'تحديث سعر الشراء من أمر الشراء ' || COALESCE(NULLIF(v_order.po_number, ''), p_order_id::text),
                  jsonb_build_object('item_id', v_item.item_id, 'from', v_old_cost, 'to', v_cost,
                                     'purchase_order_id', p_order_id, 'po_number', v_order.po_number,
                                     'staff_id', public.app_current_staff_id()));
          v_cost_updated := v_cost_updated + 1;
        END IF;
      END IF;
    END IF;

    v_item_delta := COALESCE(v_item.base_quantity, v_item.quantity, 0);
    IF v_order_type = 'return' THEN v_item_delta := -v_item_delta; END IF;
    CONTINUE WHEN v_item_delta = 0;

    PERFORM public.apply_stock_movement(
      p_operation_id   => 'po:' || p_order_id::text || ':item:' || v_item.item_id::text
                          || COALESCE(':variant:' || v_item.variant_id::text, ''),
      p_branch_id      => v_branch_id,
      p_item_id        => v_item.item_id,
      p_delta          => v_item_delta,
      p_type           => CASE WHEN v_item_delta > 0 THEN 'addition' ELSE 'deduction' END,
      p_reference_id   => p_order_id,
      p_reference_type => v_order_type,
      p_variant_id     => v_item.variant_id
    );
    -- Roll tracking (wave 1): a roll per unit received, for a cloth that tracks them.
    IF v_order_type = 'purchase' AND v_item_delta > 0 THEN
      PERFORM public.app_rolls_from_receipt(v_tenant, v_branch_id, v_item.item_id, v_item.variant_id,
        v_item.quantity, v_item.conversion_rate, v_item_delta, p_order_id);
    END IF;
  END LOOP;

  IF v_order.supplier_id IS NOT NULL AND v_order.total_amount <> 0 THEN
    v_balance_delta := CASE WHEN v_order_type = 'purchase' THEN v_order.total_amount ELSE -v_order.total_amount END;

    v_new_balance := public.increment_supplier_balance(v_order.supplier_id, v_balance_delta, p_order_id);

    INSERT INTO public.supplier_transactions (
      id, tenant_id, supplier_id, type, credit, debit,
      running_balance, reference_number, date, notes
    ) VALUES (
      p_order_id, v_tenant, v_order.supplier_id,
      CASE WHEN v_order_type = 'purchase' THEN 'purchase' ELSE 'adjustment' END,
      CASE WHEN v_order_type = 'purchase' THEN v_order.total_amount ELSE 0 END,
      CASE WHEN v_order_type = 'purchase' THEN 0 ELSE v_order.total_amount END,
      v_new_balance,
      COALESCE(NULLIF(v_order.po_number, ''), 'PO-' || upper(right(p_order_id::text, 6))),
      now(),
      CASE WHEN v_order_type = 'purchase'
        THEN 'شراء بضائع ومواد بموجب أمر الشراء رقم ' || COALESCE(NULLIF(v_order.po_number, ''), upper(right(p_order_id::text, 6)))
        ELSE 'مرتجع بضائع ومواد بموجب سند إرجاع رقم ' || COALESCE(NULLIF(v_order.po_number, ''), upper(right(p_order_id::text, 6)))
      END
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  UPDATE public.purchase_orders
     SET status = v_target_status, received_date = now(), updated_at = now()
   WHERE id = p_order_id;

  RETURN jsonb_build_object('purchase_order_id', p_order_id, 'status', v_target_status, 'replayed', false,
                            'cost_updated', v_cost_updated, 'cost_not_updated', v_cost_skipped);
END $function$;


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

      SELECT price_per_unit, tax_type, wholesale_price INTO v_catalog_price, v_line_tax_type, v_wholesale_price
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
      -- A bespoke line's tax type is the one the cashier saw (no catalog row to read it from).
      v_line_tax_type := v_item->>'taxType';
    END IF;

    v_subtotal_exvat := v_subtotal_exvat
      + ROUND(v_effective_price * COALESCE((v_item->>'quantity')::numeric, 0), 2);

    v_items_resolved := v_items_resolved || jsonb_build_object(
      'item', v_item, 'price', v_effective_price,
      'quantity', COALESCE((v_item->>'quantity')::numeric, 0),
      'taxType', CASE WHEN v_line_tax_type IN ('inclusive', 'exempt') THEN v_line_tax_type ELSE 'exclusive' END);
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
  v_doc := public.app_tax_document(
    (SELECT coalesce(jsonb_agg(jsonb_build_object('price', x->'price', 'quantity', x->'quantity', 'taxType', x->'taxType') ORDER BY o), '[]'::jsonb)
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
    qr_code, notes, created_by, created_at, kind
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
    v_staff, v_now, 'pos_sale'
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
      tax_type, line_net, line_tax, line_discount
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
      (v_doc->'lines'->((v_ord - 1)::int)->>'discount')::numeric
    )
    RETURNING id INTO v_line_id;
    v_line_ids := v_line_ids || v_line_id;
  END LOOP;

  INSERT INTO public.order_history (
    tenant_id, order_id, status, notes, updated_by_staff, updated_by_name, updated_at
  ) VALUES (
    v_tenant, v_order_id, (p_order->>'status')::order_status,
    'إنشاء الطلب عبر نقطة البيع' || public.app_offline_note(), v_staff, COALESCE(v_staff_name, 'System'), v_now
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
            'paid_amount', v_paid_amount, 'qr_code', v_qr_code
          ));

  RETURN jsonb_build_object(
    'order_id', v_order_id, 'stock_conflicts', v_conflicts, 'replayed', false, 'tracking_token', v_tracking_token,
    'order_number', v_order_number, 'invoice_number', v_invoice_number_str,
    'subtotal', v_discounted_subtotal, 'discount_amount', v_discount_amount,
    'tax_amount', v_tax_amount, 'tax_rate', v_tax_fraction, 'total_amount', v_total_amount,
    'paid_amount', v_paid_amount, 'qr_code', v_qr_code
  );
END $function$;

