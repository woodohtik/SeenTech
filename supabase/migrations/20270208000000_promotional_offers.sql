-- seen-promotional-offers-task.md, phase 3: the promotional offers («العروض الترويجية»).
--
--   * public.offers: a shop's offers (the task's section 1), read by its staff,
--     changed with settings.edit. `rule` holds the kind's values in the shape
--     of src/shared/offersEngine.ts's Offer (scope, buyQty, tiers, ...);
--     app_offers_rule_ok() checks them (founder question 13: a percentage
--     1..90, X and Y whole and positive, a bundle price above zero).
--   * order_items.offer_discount / offer_id, orders.offer_discount_amount /
--     applied_offers (a snapshot of each offer that applied: what prints and
--     what an edit recomputes from). All default to zero / null, so no stored
--     order changes. orders.discount_amount stays the manual discount only.
--   * app_tax_document(): a line may carry offerDiscount (the section 4); with
--     none on any line the result is the same as before, field for field.
--   * app_offers_apply(): the database's copy of the offers engine (IMMUTABLE,
--     reads no table), and app_active_offers(): the shop's offers in force at a
--     time, in a branch, in the shop's order.
-- The sale and order functions start using them in phase 4.
--
-- Tests: supabase/tests/offers_engine_test.sql, tax_engine_offers_test.sql
--        (generated from the shared tables), tax_engine_test.sql (unchanged),
--        offers_table_test.sql.
-- Rollback: supabase/rollbacks/20270208_promotional_offers.down.sql

-- ---------------------------------------------------------------------------
-- The tax engine with the offers' shares per line (from its snapshot).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_tax_document(p_lines jsonb, p_rate numeric, p_discount_type text DEFAULT 'percent'::text, p_discount_value numeric DEFAULT 0, p_max_discount_pct numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
DECLARE
  v_rate      numeric := GREATEST(COALESCE(p_rate, 0), 0);
  v_value     numeric := GREATEST(COALESCE(p_discount_value, 0), 0);
  v_n         int := COALESCE(jsonb_array_length(p_lines), 0);
  v_type      text[] := ARRAY[]::text[];
  v_net       numeric[] := ARRAY[]::numeric[];
  v_tax       numeric[] := ARRAY[]::numeric[];
  v_gross     numeric[] := ARRAY[]::numeric[];
  v_share     numeric[] := ARRAY[]::numeric[];
  v_line      jsonb;
  v_offer     numeric[] := ARRAY[]::numeric[];
  v_has_offers boolean := false;
  v_base      numeric;
  v_o         numeric;
  v_gross_before_offers numeric := 0;
  v_net_before_offers numeric := 0;
  v_offer_total numeric := 0;
  v_t         text;
  v_amount    numeric;
  v_n1        numeric;
  v_gross_before numeric := 0;
  v_net_before   numeric := 0;
  v_discount  numeric;
  v_sum_share numeric := 0;
  v_largest   int := 1;
  v_lines_out jsonb := '[]'::jsonb;
  v_ga        numeric;
  v_na        numeric;
  v_ta        numeric;
  v_subtotal  numeric := 0;
  v_tax_total numeric := 0;
  v_total     numeric := 0;
  i           int;
BEGIN
  FOR i IN 1..v_n LOOP
    v_line := p_lines -> (i - 1);
    v_t := CASE WHEN v_line->>'taxType' IN ('inclusive', 'exempt') THEN v_line->>'taxType' ELSE 'exclusive' END;
    -- seen-promotional-offers-task.md: the line's share of the offers comes off its amount first.
    v_base := round(COALESCE((v_line->>'price')::numeric, 0) * COALESCE((v_line->>'quantity')::numeric, 0), 2);
    v_o := LEAST(GREATEST(round(COALESCE((v_line->>'offerDiscount')::numeric, 0), 2), 0), v_base);
    IF v_o > 0 THEN v_has_offers := true; END IF;
    v_offer := v_offer || v_o;
    v_offer_total := v_offer_total + v_o;
    v_gross_before_offers := v_gross_before_offers
      + CASE WHEN v_t = 'exclusive' AND v_rate > 0 THEN v_base + round(v_base * v_rate, 2) ELSE v_base END;
    v_net_before_offers := v_net_before_offers
      + CASE WHEN v_t = 'inclusive' AND v_rate > 0 THEN round(v_base / (1 + v_rate), 2) ELSE v_base END;
    v_amount := v_base - v_o;
    v_type := v_type || v_t;
    IF v_t = 'exclusive' AND v_rate > 0 THEN
      v_net := v_net || v_amount;
      v_tax := v_tax || round(v_amount * v_rate, 2);
      v_gross := v_gross || (v_amount + round(v_amount * v_rate, 2));
    ELSIF v_t = 'inclusive' AND v_rate > 0 THEN
      v_n1 := round(v_amount / (1 + v_rate), 2);
      v_net := v_net || v_n1;
      v_tax := v_tax || (v_amount - v_n1);
      v_gross := v_gross || v_amount;
    ELSE
      v_net := v_net || v_amount;
      v_tax := v_tax || 0::numeric;
      v_gross := v_gross || v_amount;
    END IF;
    v_gross_before := v_gross_before + v_gross[i];
    v_net_before := v_net_before + v_net[i];
    IF v_gross[i] > v_gross[v_largest] THEN v_largest := i; END IF;
  END LOOP;

  IF p_discount_type = 'fixed' THEN
    v_discount := LEAST(round(v_value, 2), v_gross_before);
  ELSE
    v_discount := round(v_gross_before * LEAST(v_value, 100) / 100, 2);
  END IF;
  IF p_max_discount_pct IS NOT NULL THEN
    v_discount := LEAST(v_discount, round(v_gross_before * GREATEST(p_max_discount_pct, 0) / 100, 2));
  END IF;

  FOR i IN 1..v_n LOOP
    v_share := v_share || CASE WHEN v_gross_before > 0 THEN round(v_discount * v_gross[i] / v_gross_before, 2) ELSE 0 END;
    v_sum_share := v_sum_share + v_share[i];
  END LOOP;
  IF v_n > 0 THEN
    v_share[v_largest] := v_share[v_largest] + (v_discount - v_sum_share);
  END IF;

  FOR i IN 1..v_n LOOP
    v_ga := v_gross[i] - v_share[i];
    IF v_type[i] = 'exempt' OR v_rate <= 0 THEN
      v_na := v_ga; v_ta := 0;
    ELSE
      v_na := round(v_ga / (1 + v_rate), 2); v_ta := v_ga - v_na;
    END IF;
    v_subtotal := v_subtotal + v_na;
    v_tax_total := v_tax_total + v_ta;
    v_total := v_total + v_ga;
    v_lines_out := v_lines_out || (jsonb_build_object(
      'taxType', v_type[i], 'net', v_net[i], 'tax', v_tax[i], 'gross', v_gross[i],
      'discount', v_share[i], 'netAfter', v_na, 'taxAfter', v_ta, 'grossAfter', v_ga)
      || CASE WHEN v_has_offers THEN jsonb_build_object('offerDiscount', v_offer[i]) ELSE '{}'::jsonb END);
  END LOOP;

  RETURN jsonb_build_object(
    'lines', v_lines_out,
    'netBefore', v_net_before, 'grossBefore', v_gross_before,
    'discountGross', v_discount, 'discountNet', v_net_before - v_subtotal,
    'subtotal', v_subtotal, 'tax', v_tax_total, 'total', v_total)
    || CASE WHEN v_has_offers THEN jsonb_build_object(
         'offerDiscount', v_offer_total, 'grossBeforeOffers', v_gross_before_offers,
         'offerDiscountGross', v_gross_before_offers - v_gross_before,
         'netBeforeOffers', v_net_before_offers, 'offerDiscountNet', v_net_before_offers - v_net_before) ELSE '{}'::jsonb END;
END;
$function$;

-- ---------------------------------------------------------------------------
-- The offers table.
-- ---------------------------------------------------------------------------

-- Whether an offer's values are sound for its kind (founder question 13).
CREATE OR REPLACE FUNCTION public.app_offers_scope_ok(p jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p IS NOT NULL AND jsonb_typeof(p) = 'object'
     AND p->>'kind' IN ('tailoring', 'products', 'services', 'all')
     AND (p->'itemIds' IS NULL OR jsonb_typeof(p->'itemIds') IN ('array', 'null'))
     AND char_length(COALESCE(p->>'garmentType', '')) <= 60
     AND char_length(COALESCE(p->>'categoryKey', '')) <= 60;
$$;

CREATE OR REPLACE FUNCTION public.app_offers_rule_ok(p_kind text, r jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  t jsonb;
  n int := 0;
BEGIN
  IF r IS NULL OR jsonb_typeof(r) <> 'object' OR NOT public.app_offers_scope_ok(r->'scope') THEN RETURN false; END IF;
  IF r->'maxUses' IS NOT NULL AND jsonb_typeof(r->'maxUses') <> 'null'
     AND NOT (jsonb_typeof(r->'maxUses') = 'number' AND (r->>'maxUses')::numeric >= 1 AND (r->>'maxUses')::numeric = trunc((r->>'maxUses')::numeric)) THEN
    RETURN false;
  END IF;
  IF p_kind = 'buy_x_get_y' THEN
    RETURN jsonb_typeof(r->'buyQty') = 'number' AND jsonb_typeof(r->'getQty') = 'number'
       AND (r->>'buyQty')::numeric BETWEEN 1 AND 50 AND (r->>'buyQty')::numeric = trunc((r->>'buyQty')::numeric)
       AND (r->>'getQty')::numeric BETWEEN 1 AND 50 AND (r->>'getQty')::numeric = trunc((r->>'getQty')::numeric)
       AND jsonb_typeof(r->'getPercent') = 'number' AND (r->>'getPercent')::numeric BETWEEN 1 AND 100
       AND (r->'rewardScope' IS NULL OR jsonb_typeof(r->'rewardScope') = 'null' OR public.app_offers_scope_ok(r->'rewardScope'));
  ELSIF p_kind = 'quantity_tiers' THEN
    IF jsonb_typeof(r->'tiers') <> 'array' OR jsonb_array_length(r->'tiers') NOT BETWEEN 1 AND 10 THEN RETURN false; END IF;
    FOR t IN SELECT * FROM jsonb_array_elements(r->'tiers') LOOP
      IF jsonb_typeof(t->'minQty') <> 'number' OR jsonb_typeof(t->'percent') <> 'number'
         OR (t->>'minQty')::numeric < 2 OR (t->>'percent')::numeric NOT BETWEEN 1 AND 90 THEN RETURN false; END IF;
      n := n + 1;
    END LOOP;
    RETURN n > 0;
  ELSIF p_kind = 'scope_discount' THEN
    RETURN r->>'mode' IN ('percent', 'amount') AND jsonb_typeof(r->'value') = 'number'
       AND CASE WHEN r->>'mode' = 'percent' THEN (r->>'value')::numeric BETWEEN 1 AND 90 ELSE (r->>'value')::numeric > 0 END;
  ELSIF p_kind = 'bundle_price' THEN
    RETURN jsonb_typeof(r->'bundleQty') = 'number' AND jsonb_typeof(r->'bundlePrice') = 'number'
       AND (r->>'bundleQty')::numeric BETWEEN 2 AND 50 AND (r->>'bundleQty')::numeric = trunc((r->>'bundleQty')::numeric)
       AND (r->>'bundlePrice')::numeric > 0;
  ELSIF p_kind = 'order_threshold' THEN
    RETURN r->>'mode' IN ('percent', 'amount') AND jsonb_typeof(r->'value') = 'number'
       AND jsonb_typeof(r->'minAmount') = 'number' AND (r->>'minAmount')::numeric > 0
       AND CASE WHEN r->>'mode' = 'percent' THEN (r->>'value')::numeric BETWEEN 1 AND 90
                ELSE (r->>'value')::numeric > 0 AND (r->>'value')::numeric < (r->>'minAmount')::numeric END;
  END IF;
  RETURN false;
END;
$$;

CREATE TABLE IF NOT EXISTS public.offers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name_ar     text NOT NULL CHECK (char_length(btrim(name_ar)) BETWEEN 1 AND 80),
  name_en     text CHECK (name_en IS NULL OR char_length(name_en) <= 80),
  name_ur     text CHECK (name_ur IS NULL OR char_length(name_ur) <= 80),
  kind        text NOT NULL CHECK (kind IN ('buy_x_get_y', 'quantity_tiers', 'scope_discount', 'bundle_price', 'order_threshold')),
  rule        jsonb NOT NULL,
  starts_on   date NOT NULL,
  ends_on     date,
  branch_ids  uuid[],
  license_no  text CHECK (license_no IS NULL OR char_length(license_no) <= 60),
  is_active   boolean NOT NULL DEFAULT true,
  sort        integer NOT NULL DEFAULT 0,
  created_by  uuid DEFAULT auth.uid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT offers_dates CHECK (ends_on IS NULL OR ends_on >= starts_on),
  CONSTRAINT offers_rule CHECK (public.app_offers_rule_ok(kind, rule))
);
CREATE INDEX IF NOT EXISTS offers_tenant_sort_idx ON public.offers (tenant_id, sort);

CREATE OR REPLACE FUNCTION public.offers_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_offers_touch ON public.offers;
CREATE TRIGGER trg_offers_touch BEFORE UPDATE ON public.offers FOR EACH ROW EXECUTE FUNCTION public.offers_touch();

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS offers_read ON public.offers;
CREATE POLICY offers_read ON public.offers FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS offers_insert ON public.offers;
CREATE POLICY offers_insert ON public.offers FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit')
              AND (branch_ids IS NULL OR NOT EXISTS (
                SELECT 1 FROM unnest(branch_ids) b WHERE NOT EXISTS (
                  SELECT 1 FROM public.branches x WHERE x.id = b AND x.tenant_id = offers.tenant_id))));
DROP POLICY IF EXISTS offers_update ON public.offers;
CREATE POLICY offers_update ON public.offers FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'))
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit')
              AND (branch_ids IS NULL OR NOT EXISTS (
                SELECT 1 FROM unnest(branch_ids) b WHERE NOT EXISTS (
                  SELECT 1 FROM public.branches x WHERE x.id = b AND x.tenant_id = offers.tenant_id))));
DROP POLICY IF EXISTS offers_delete ON public.offers;
CREATE POLICY offers_delete ON public.offers FOR DELETE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.offers TO authenticated;

-- An offer in the engine's shape (src/shared/offersEngine.ts's Offer).
CREATE OR REPLACE FUNCTION public.app_offer_json(o public.offers)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT o.rule || jsonb_build_object('id', o.id, 'name', o.name_ar, 'kind', o.kind, 'licenseNo', NULLIF(btrim(COALESCE(o.license_no, '')), ''));
$$;

-- The shop's offers in force at p_at (the shop's days: Saudi time), in the
-- branch p_branch (null: any branch), in the shop's order.
CREATE OR REPLACE FUNCTION public.app_active_offers(p_at timestamptz DEFAULT now(), p_branch uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(jsonb_agg(public.app_offer_json(o) ORDER BY o.sort, o.created_at, o.id), '[]'::jsonb)
    FROM public.offers o
   WHERE o.tenant_id = app_current_tenant_id()
     AND o.is_active
     AND (COALESCE(p_at, now()) AT TIME ZONE 'Asia/Riyadh')::date >= o.starts_on
     AND (o.ends_on IS NULL OR (COALESCE(p_at, now()) AT TIME ZONE 'Asia/Riyadh')::date <= o.ends_on)
     AND (o.branch_ids IS NULL OR cardinality(o.branch_ids) = 0 OR p_branch IS NULL OR p_branch = ANY (o.branch_ids));
$$;
REVOKE ALL ON FUNCTION public.app_active_offers(timestamptz, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_active_offers(timestamptz, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- The orders' new columns (zero / null: no stored order changes).
-- ---------------------------------------------------------------------------
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS offer_discount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS offer_id uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS offer_discount_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS applied_offers jsonb;

-- ---------------------------------------------------------------------------
-- The offers engine (src/shared/offersEngine.ts), the same rules to the halala.
-- ---------------------------------------------------------------------------

-- A kind of piece as the shop wrote it, compared after this (normalizeGarmentType).
CREATE OR REPLACE FUNCTION public.app_offers_norm(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(btrim(regexp_replace(
    translate(regexp_replace(normalize(COALESCE(p, ''), NFKC), '[\u064B-\u065F\u0670\u0640]', '', 'g'), U&'\0623\0625\0622\0671\0629\0649', U&'\0627\0627\0627\0627\0647\064A'),
    '\s+', ' ', 'g')));
$$;

-- inScope(): whether a line is in an offer's scope.
CREATE OR REPLACE FUNCTION public.app_offers_in_scope(p_scope jsonb, p_line jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_kind text := p_scope->>'kind';
  v_ids  jsonb := p_scope->'itemIds';
  v_has_ids boolean := jsonb_typeof(p_scope->'itemIds') = 'array' AND jsonb_array_length(p_scope->'itemIds') > 0;
BEGIN
  IF p_scope IS NULL OR jsonb_typeof(p_scope) <> 'object' OR COALESCE((p_line->>'wholesale')::boolean, false) THEN RETURN false; END IF;
  IF v_kind = 'all' THEN RETURN true; END IF;
  IF v_kind = 'tailoring' THEN
    IF p_line->>'kind' <> 'tailoring' THEN RETURN false; END IF;
    RETURN COALESCE(p_scope->>'garmentType', '') = ''
        OR public.app_offers_norm(p_scope->>'garmentType') = public.app_offers_norm(p_line->>'garmentType');
  END IF;
  IF v_kind = 'products' THEN
    IF p_line->>'kind' <> 'product' THEN RETURN false; END IF;
    IF v_has_ids THEN RETURN COALESCE(p_line->>'itemId', '') <> '' AND v_ids ? (p_line->>'itemId'); END IF;
    RETURN COALESCE(p_scope->>'categoryKey', '') = '' OR p_scope->>'categoryKey' = p_line->>'categoryKey';
  END IF;
  IF v_kind = 'services' THEN
    IF p_line->>'kind' <> 'service' THEN RETURN false; END IF;
    RETURN NOT v_has_ids OR (COALESCE(p_line->>'itemId', '') <> '' AND v_ids ? (p_line->>'itemId'));
  END IF;
  RETURN false;
END;
$$;

-- share(): a discount over the parts by their amounts, in the order of the lines;
-- each share rounded, the remainder to the largest (the first of the largest).
-- p_line / p_idx give the order; the result is aligned with the inputs.
CREATE OR REPLACE FUNCTION public.app_offers_share(p_discount numeric, p_line int[], p_idx int[], p_amount numeric[])
RETURNS numeric[] LANGUAGE plpgsql IMMUTABLE AS $$
#variable_conflict use_column
DECLARE
  v_n int := COALESCE(array_length(p_amount, 1), 0);
  v_order int[];
  v_total numeric := 0;
  v_shares numeric[] := array_fill(0::numeric, ARRAY[GREATEST(v_n, 1)]);
  v_sum numeric := 0;
  v_largest int;
  k int;
BEGIN
  IF v_n = 0 THEN RETURN ARRAY[]::numeric[]; END IF;
  SELECT array_agg(i ORDER BY p_line[i], p_idx[i], i) INTO v_order FROM generate_series(1, v_n) i;
  FOREACH k IN ARRAY v_order LOOP v_total := v_total + p_amount[k]; END LOOP;
  FOREACH k IN ARRAY v_order LOOP
    v_shares[k] := CASE WHEN v_total > 0 THEN round(p_discount * p_amount[k] / v_total, 2) ELSE 0 END;
    v_sum := v_sum + v_shares[k];
  END LOOP;
  v_largest := v_order[1];
  FOREACH k IN ARRAY v_order LOOP IF p_amount[k] > p_amount[v_largest] THEN v_largest := k; END IF; END LOOP;
  v_shares[v_largest] := v_shares[v_largest] + (p_discount - v_sum);
  RETURN v_shares;
END;
$$;

-- computeOffers(): the applied offers, each line's share, and the total.
CREATE OR REPLACE FUNCTION public.app_offers_apply(p_offers jsonb, p_lines jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
#variable_conflict use_column
DECLARE
  v_nl int := COALESCE(jsonb_array_length(p_lines), 0);
  v_line_amount numeric[] := ARRAY[]::numeric[];
  v_line_disc numeric[] := ARRAY[]::numeric[];
  v_line_offer text[] := ARRAY[]::text[];
  -- the units: a piece, or for a line sold by length the whole line
  u_line int[] := ARRAY[]::int[]; u_idx int[] := ARRAY[]::int[]; u_amount numeric[] := ARRAY[]::numeric[];
  u_qty numeric[] := ARRAY[]::numeric[]; u_whole boolean[] := ARRAY[]::boolean[]; u_taken boolean[] := ARRAY[]::boolean[];
  v_applied jsonb := '[]'::jsonb;
  v_offer jsonb; v_kind text; v_cap int; v_x int; v_y int; v_off numeric; v_value numeric; v_n int; v_price numeric;
  v_line jsonb; v_q numeric; v_p numeric;
  v_buy int[]; v_cand int[]; v_paid int[]; v_reward int[]; v_parts int[]; v_group int[];
  v_groups int; v_groups_buy int; v_discount numeric; v_amount numeric; v_count numeric; v_saving numeric; v_pct numeric;
  -- a commit's participants: line, order key and amount (and, for real units, the unit)
  c_line int[]; c_idx int[]; c_amount numeric[]; c_unit int[];
  v_shares numeric[]; v_next numeric[]; v_ok boolean; v_done boolean := false;
  i int; k int; g int; v_total numeric := 0;
BEGIN
  FOR i IN 1..v_nl LOOP
    v_line := p_lines -> (i - 1);
    v_p := COALESCE((v_line->>'price')::numeric, 0);
    v_q := COALESCE((v_line->>'quantity')::numeric, 0);
    v_line_amount := v_line_amount || round(v_p * v_q, 2);
    v_line_disc := v_line_disc || 0::numeric;
    v_line_offer := v_line_offer || NULL::text;
    IF v_q > 0 THEN
      IF v_q = trunc(v_q) THEN
        FOR k IN 0..(v_q::int - 1) LOOP
          u_line := u_line || i; u_idx := u_idx || k; u_amount := u_amount || round(v_p, 2);
          u_qty := u_qty || 1::numeric; u_whole := u_whole || true; u_taken := u_taken || false;
        END LOOP;
      ELSE
        u_line := u_line || i; u_idx := u_idx || 0; u_amount := u_amount || round(v_p * v_q, 2);
        u_qty := u_qty || v_q; u_whole := u_whole || false; u_taken := u_taken || false;
      END IF;
    END IF;
  END LOOP;

  -- The offers in the shop's order; the order offers (kind 5) last.
  FOR v_offer IN
    SELECT o FROM jsonb_array_elements(COALESCE(p_offers, '[]'::jsonb)) WITH ORDINALITY AS t(o, n)
     ORDER BY (o->>'kind' = 'order_threshold'), n
  LOOP
    EXIT WHEN v_done;
    v_kind := v_offer->>'kind';
    v_cap := CASE WHEN COALESCE((v_offer->>'maxUses')::numeric, 0) > 0 THEN floor((v_offer->>'maxUses')::numeric)::int ELSE 2147483647 END;
    c_line := NULL; v_discount := 0;

    IF v_kind = 'buy_x_get_y' THEN
      v_x := floor(COALESCE((v_offer->>'buyQty')::numeric, 0))::int;
      v_y := floor(COALESCE((v_offer->>'getQty')::numeric, 0))::int;
      v_off := LEAST(GREATEST(COALESCE((v_offer->>'getPercent')::numeric, 100), 0), 100);
      IF v_x >= 1 AND v_y >= 1 AND v_off > 0 THEN
        IF jsonb_typeof(v_offer->'rewardScope') = 'object' THEN
          SELECT array_agg(k ORDER BY u_amount[k] DESC, u_line[k], u_idx[k]) INTO v_buy FROM generate_series(1, COALESCE(array_length(u_line, 1), 0)) k
           WHERE NOT u_taken[k] AND u_whole[k] AND public.app_offers_in_scope(v_offer->'scope', p_lines -> (u_line[k] - 1));
          v_buy := COALESCE(v_buy, ARRAY[]::int[]);
          v_groups_buy := COALESCE(array_length(v_buy, 1), 0) / v_x;
          SELECT array_agg(k ORDER BY u_amount[k] DESC, u_line[k], u_idx[k]) INTO v_cand FROM generate_series(1, COALESCE(array_length(u_line, 1), 0)) k
           WHERE NOT u_taken[k] AND u_whole[k] AND public.app_offers_in_scope(v_offer->'rewardScope', p_lines -> (u_line[k] - 1))
             AND NOT (k = ANY (COALESCE(v_buy[1:v_groups_buy * v_x], ARRAY[]::int[])));
          v_cand := COALESCE(v_cand, ARRAY[]::int[]);
          v_groups := LEAST(v_groups_buy, COALESCE(array_length(v_cand, 1), 0) / v_y, v_cap);
          IF v_groups >= 1 THEN
            v_paid := v_buy[1:v_groups * v_x];
            v_reward := v_cand[(array_length(v_cand, 1) - v_groups * v_y + 1):array_length(v_cand, 1)];
          END IF;
        ELSE
          SELECT array_agg(k ORDER BY u_amount[k] DESC, u_line[k], u_idx[k]) INTO v_cand FROM generate_series(1, COALESCE(array_length(u_line, 1), 0)) k
           WHERE NOT u_taken[k] AND u_whole[k] AND public.app_offers_in_scope(v_offer->'scope', p_lines -> (u_line[k] - 1));
          v_cand := COALESCE(v_cand, ARRAY[]::int[]);
          v_groups := LEAST(COALESCE(array_length(v_cand, 1), 0) / (v_x + v_y), v_cap);
          IF v_groups >= 1 THEN
            v_paid := v_cand[1:v_groups * v_x];
            v_reward := v_cand[(array_length(v_cand, 1) - v_groups * v_y + 1):array_length(v_cand, 1)];
          END IF;
        END IF;
        IF v_groups >= 1 THEN
          FOREACH k IN ARRAY v_reward LOOP v_discount := v_discount + round(u_amount[k] * v_off / 100, 2); END LOOP;
          v_parts := v_paid || v_reward;
          SELECT array_agg(u_line[k] ORDER BY n), array_agg(u_idx[k] ORDER BY n), array_agg(u_amount[k] ORDER BY n), array_agg(k ORDER BY n)
            INTO c_line, c_idx, c_amount, c_unit FROM unnest(v_parts) WITH ORDINALITY AS t(k, n);
        END IF;
      END IF;

    ELSIF v_kind IN ('quantity_tiers', 'scope_discount') THEN
      SELECT array_agg(k ORDER BY k) INTO v_parts FROM generate_series(1, COALESCE(array_length(u_line, 1), 0)) k
       WHERE NOT u_taken[k] AND public.app_offers_in_scope(v_offer->'scope', p_lines -> (u_line[k] - 1));
      IF v_parts IS NOT NULL THEN
        v_count := 0; v_amount := 0;
        FOREACH k IN ARRAY v_parts LOOP v_count := v_count + u_qty[k]; v_amount := v_amount + u_amount[k]; END LOOP;
        IF v_kind = 'quantity_tiers' THEN
          SELECT LEAST(GREATEST(COALESCE((t->>'percent')::numeric, 0), 0), 100) INTO v_pct
            FROM jsonb_array_elements(COALESCE(v_offer->'tiers', '[]'::jsonb)) t
           WHERE v_count >= (t->>'minQty')::numeric ORDER BY (t->>'minQty')::numeric DESC LIMIT 1;
          IF FOUND THEN v_discount := round(v_amount * v_pct / 100, 2); END IF;
        ELSE
          v_value := GREATEST(COALESCE((v_offer->>'value')::numeric, 0), 0);
          v_discount := CASE WHEN v_offer->>'mode' = 'amount' THEN round(v_value * v_count, 2)
                             ELSE round(v_amount * LEAST(v_value, 100) / 100, 2) END;
        END IF;
        SELECT array_agg(u_line[k] ORDER BY n), array_agg(u_idx[k] ORDER BY n), array_agg(u_amount[k] ORDER BY n), array_agg(k ORDER BY n)
          INTO c_line, c_idx, c_amount, c_unit FROM unnest(v_parts) WITH ORDINALITY AS t(k, n);
      END IF;

    ELSIF v_kind = 'bundle_price' THEN
      v_n := floor(COALESCE((v_offer->>'bundleQty')::numeric, 0))::int;
      v_price := round(COALESCE((v_offer->>'bundlePrice')::numeric, 0), 2);
      IF v_n >= 1 AND v_price > 0 THEN
        SELECT array_agg(k ORDER BY u_amount[k] DESC, u_line[k], u_idx[k]) INTO v_cand FROM generate_series(1, COALESCE(array_length(u_line, 1), 0)) k
         WHERE NOT u_taken[k] AND u_whole[k] AND public.app_offers_in_scope(v_offer->'scope', p_lines -> (u_line[k] - 1));
        v_cand := COALESCE(v_cand, ARRAY[]::int[]);
        v_groups := LEAST(COALESCE(array_length(v_cand, 1), 0) / v_n, v_cap);
        v_parts := ARRAY[]::int[];
        FOR g IN 0..(v_groups - 1) LOOP
          v_group := v_cand[(g * v_n + 1):(g * v_n + v_n)];
          v_saving := 0;
          FOREACH k IN ARRAY v_group LOOP v_saving := v_saving + u_amount[k]; END LOOP;
          v_saving := round(v_saving - v_price, 2);
          IF v_saving > 0 THEN v_discount := v_discount + v_saving; v_parts := v_parts || v_group; END IF;
        END LOOP;
        IF array_length(v_parts, 1) > 0 THEN
          SELECT array_agg(u_line[k] ORDER BY n), array_agg(u_idx[k] ORDER BY n), array_agg(u_amount[k] ORDER BY n), array_agg(k ORDER BY n)
            INTO c_line, c_idx, c_amount, c_unit FROM unnest(v_parts) WITH ORDINALITY AS t(k, n);
        END IF;
      END IF;

    ELSIF v_kind = 'order_threshold' THEN
      -- One part per line in scope, its amount after the other offers.
      SELECT array_agg(i ORDER BY i), array_agg(0 ORDER BY i), array_agg(round(v_line_amount[i] - v_line_disc[i], 2) ORDER BY i)
        INTO c_line, c_idx, c_amount FROM generate_series(1, v_nl) i
       WHERE COALESCE((p_lines -> (i - 1) ->> 'quantity')::numeric, 0) > 0 AND public.app_offers_in_scope(v_offer->'scope', p_lines -> (i - 1));
      c_unit := NULL;
      v_amount := 0;
      IF c_line IS NOT NULL THEN FOR k IN 1..array_length(c_amount, 1) LOOP v_amount := v_amount + c_amount[k]; END LOOP; END IF;
      IF c_line IS NULL OR v_amount <= 0 OR v_amount < GREATEST(COALESCE((v_offer->>'minAmount')::numeric, 0), 0) THEN
        c_line := NULL;
      ELSE
        v_value := GREATEST(COALESCE((v_offer->>'value')::numeric, 0), 0);
        v_discount := CASE WHEN v_offer->>'mode' = 'amount' THEN LEAST(round(v_value, 2), v_amount)
                           ELSE round(v_amount * LEAST(v_value, 100) / 100, 2) END;
      END IF;
    END IF;

    -- commit(): the shares, unless a line would reach zero (rule 9).
    v_discount := round(v_discount, 2);
    IF c_line IS NOT NULL AND v_discount > 0 THEN
      v_shares := public.app_offers_share(v_discount, c_line, c_idx, c_amount);
      v_next := v_line_disc;
      FOR k IN 1..array_length(c_line, 1) LOOP v_next[c_line[k]] := v_next[c_line[k]] + v_shares[k]; END LOOP;
      v_ok := true;
      FOR i IN 1..v_nl LOOP
        IF v_next[i] > 0 AND round(v_line_amount[i] - v_next[i], 2) <= 0 THEN v_ok := false; END IF;
      END LOOP;
      IF v_ok THEN
        FOR i IN 1..v_nl LOOP
          IF v_next[i] > v_line_disc[i] AND v_line_offer[i] IS NULL THEN v_line_offer[i] := v_offer->>'id'; END IF;
        END LOOP;
        v_line_disc := v_next;
        IF c_unit IS NOT NULL THEN FOREACH k IN ARRAY c_unit LOOP u_taken[k] := true; END LOOP; END IF;
        v_applied := v_applied || jsonb_build_object('id', v_offer->>'id', 'name', v_offer->>'name', 'kind', v_kind,
                                                      'amount', v_discount, 'licenseNo', NULLIF(v_offer->>'licenseNo', ''));
        v_total := v_total + v_discount;
        -- One order offer per invoice: the first that applies.
        IF v_kind = 'order_threshold' THEN v_done := true; END IF;
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('applied', v_applied, 'lineDiscounts', to_jsonb(v_line_disc), 'lineOfferIds', to_jsonb(v_line_offer), 'total', v_total);
END;
$$;
