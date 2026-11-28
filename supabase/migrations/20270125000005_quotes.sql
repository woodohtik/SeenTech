-- seen-open-verticals-task.md, shared item 3 and wave 2 item 4: quotes.
--
--   * public.quotes: the customer, a number per shop, status (draft, sent,
--     change_requested, approved, rejected, expired, converted), valid until,
--     the deposit %, a token for the customer's link, the customer's answer
--     (option, name, time, note), and the order it became.
--   * public.quote_lines: the order's line shapes -- a piece (its type,
--     fabric, metres, fields) or a service -- each in every option
--     (option_key NULL: delivery, installation) or in one option ('أ', 'ب'):
--     the same sofa in three grades of fabric, and the customer picks one.
--   * quote_public_view / quote_public_respond: the customer's link, the
--     server's only (service role) -- it rate-limits the link like order
--     tracking. Each option's total comes from the one tax engine.
--   * convert_quote_to_order: an approved quote becomes an order through
--     create_tailoring_order (the same checks, prices, tax and deposit),
--     with the common lines and the chosen option's, once.
--   * RLS: the shop's own; read with orders.view, write with orders.create /
--     orders.edit.
--
-- Test: supabase/tests/quotes_test.sql
-- Rollback: supabase/rollbacks/20270125_quotes.down.sql

CREATE TABLE IF NOT EXISTS public.quotes (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  quote_number    integer NOT NULL DEFAULT 0,
  customer_id     uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name   text NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 1 AND 160),
  customer_phone  text,
  status          text NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft', 'sent', 'change_requested', 'approved', 'rejected', 'expired', 'converted')),
  valid_until     date,
  deposit_percent numeric NOT NULL DEFAULT 0 CHECK (deposit_percent >= 0 AND deposit_percent <= 100),
  notes           text CHECK (notes IS NULL OR length(notes) <= 2000),
  token           uuid NOT NULL DEFAULT gen_random_uuid(),
  chosen_option   text,
  responded_name  text,
  responded_at    timestamptz,
  response_note   text,
  order_id        uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  appointment_id  uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  created_by      uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (token)
);
CREATE UNIQUE INDEX IF NOT EXISTS quotes_tenant_number_uq ON public.quotes (tenant_id, quote_number);
CREATE INDEX IF NOT EXISTS quotes_tenant_created_idx ON public.quotes (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.quote_lines (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id        uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  tenant_id       uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  option_key      text CHECK (option_key IS NULL OR length(btrim(option_key)) BETWEEN 1 AND 20),
  kind            text NOT NULL DEFAULT 'piece' CHECK (kind IN ('piece', 'service')),
  garment_type    text,
  item_id         uuid REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  fabric_id       uuid REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  fabric          text,
  name            text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
  quantity        numeric NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity <= 10000),
  price           numeric NOT NULL DEFAULT 0 CHECK (price >= 0),
  consumed_meters numeric NOT NULL DEFAULT 0 CHECK (consumed_meters >= 0),
  attributes      jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort            integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS quote_lines_quote_idx ON public.quote_lines (quote_id, sort);

-- A quote's number: the shop's next one; who wrote it.
CREATE OR REPLACE FUNCTION public.app_quotes_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('quotes:' || NEW.tenant_id::text));
  SELECT COALESCE(max(quote_number), 0) + 1 INTO NEW.quote_number FROM public.quotes WHERE tenant_id = NEW.tenant_id;
  NEW.created_by := COALESCE(NEW.created_by, public.app_current_staff_id());
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_quotes_before_insert ON public.quotes;
CREATE TRIGGER trg_quotes_before_insert BEFORE INSERT ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.app_quotes_before_insert();

ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.quote_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_lines FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS quotes_read ON public.quotes;
CREATE POLICY quotes_read ON public.quotes FOR SELECT
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('orders.view')));
DROP POLICY IF EXISTS quotes_insert ON public.quotes;
CREATE POLICY quotes_insert ON public.quotes FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND (app_has_permission('orders.create') OR app_has_permission('orders.edit'))
              AND (customer_id IS NULL OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.tenant_id = quotes.tenant_id)));
DROP POLICY IF EXISTS quotes_update ON public.quotes;
CREATE POLICY quotes_update ON public.quotes FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND (app_has_permission('orders.create') OR app_has_permission('orders.edit')))
  WITH CHECK (tenant_id = app_current_tenant_id() AND status <> 'converted'
              AND (customer_id IS NULL OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.tenant_id = quotes.tenant_id)));
DROP POLICY IF EXISTS quotes_delete ON public.quotes;
CREATE POLICY quotes_delete ON public.quotes FOR DELETE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('orders.edit') AND status <> 'converted');

DROP POLICY IF EXISTS quote_lines_read ON public.quote_lines;
CREATE POLICY quote_lines_read ON public.quote_lines FOR SELECT
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('orders.view')));
DROP POLICY IF EXISTS quote_lines_write ON public.quote_lines;
CREATE POLICY quote_lines_write ON public.quote_lines FOR ALL
  USING (tenant_id = app_current_tenant_id() AND (app_has_permission('orders.create') OR app_has_permission('orders.edit')))
  WITH CHECK (tenant_id = app_current_tenant_id() AND (app_has_permission('orders.create') OR app_has_permission('orders.edit'))
              AND EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND q.tenant_id = quote_lines.tenant_id AND q.status <> 'converted')
              AND (item_id IS NULL OR EXISTS (SELECT 1 FROM public.inventory_items i WHERE i.id = item_id AND i.tenant_id = quote_lines.tenant_id))
              AND (fabric_id IS NULL OR EXISTS (SELECT 1 FROM public.inventory_items i WHERE i.id = fabric_id AND i.tenant_id = quote_lines.tenant_id)));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quotes, public.quote_lines TO authenticated;

-- The customer's view of a quote (the server's only): the shop, the quote,
-- its lines, and each option's total (the lines every option has + its own).
CREATE OR REPLACE FUNCTION public.quote_public_view(p_token uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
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
      SELECT coalesce(jsonb_agg(jsonb_build_object('price', price, 'quantity', quantity, 'taxType', v_type) ORDER BY sort), '[]'::jsonb)
        FROM public.quote_lines WHERE quote_id = q.id AND (option_key IS NULL OR option_key = v_key)), v_rate, 'fixed', 0, 100);
    v_options := v_options || jsonb_build_object('key', v_key, 'total', (v_doc->>'total')::numeric, 'tax', (v_doc->>'tax')::numeric);
  END LOOP;
  IF jsonb_array_length(v_options) = 0 THEN
    v_doc := public.app_tax_document((
      SELECT coalesce(jsonb_agg(jsonb_build_object('price', price, 'quantity', quantity, 'taxType', v_type) ORDER BY sort), '[]'::jsonb)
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
                                                           'price', price, 'fabric', fabric) ORDER BY sort), '[]'::jsonb)
                FROM public.quote_lines WHERE quote_id = q.id),
    'options', v_options);
END $$;

-- The customer's answer (the server's only): approve an option with their
-- name, ask for a change, or decline -- once, while the quote is open.
CREATE OR REPLACE FUNCTION public.quote_public_respond(p_token uuid, p_action text, p_option text, p_name text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  q record;
  v_name text := btrim(COALESCE(p_name, ''));
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_has_options boolean;
BEGIN
  SELECT * INTO q FROM public.quotes WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'العرض غير موجود' USING ERRCODE = 'P0002'; END IF;
  IF q.status NOT IN ('sent', 'change_requested') THEN
    RAISE EXCEPTION 'تم الرد على هذا العرض' USING ERRCODE = '22023';
  END IF;
  IF q.valid_until IS NOT NULL AND q.valid_until < current_date THEN
    RAISE EXCEPTION 'انتهت صلاحية العرض' USING ERRCODE = '22023';
  END IF;
  IF length(v_name) < 2 OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'الاسم مطلوب' USING ERRCODE = '22023';
  END IF;
  IF v_note IS NOT NULL AND length(v_note) > 1000 THEN
    RAISE EXCEPTION 'الملاحظة طويلة' USING ERRCODE = '22023';
  END IF;
  IF p_action = 'approve' THEN
    v_has_options := EXISTS (SELECT 1 FROM public.quote_lines WHERE quote_id = q.id AND option_key IS NOT NULL);
    IF v_has_options AND NOT EXISTS (SELECT 1 FROM public.quote_lines WHERE quote_id = q.id AND option_key = p_option) THEN
      RAISE EXCEPTION 'اختر أحد الخيارات' USING ERRCODE = '22023';
    END IF;
    UPDATE public.quotes SET status = 'approved', chosen_option = CASE WHEN v_has_options THEN p_option END,
           responded_name = v_name, responded_at = now(), response_note = v_note, updated_at = now() WHERE id = q.id;
  ELSIF p_action = 'request_change' THEN
    IF v_note IS NULL THEN RAISE EXCEPTION 'اكتب التعديل المطلوب' USING ERRCODE = '22023'; END IF;
    UPDATE public.quotes SET status = 'change_requested', responded_name = v_name, responded_at = now(), response_note = v_note, updated_at = now()
     WHERE id = q.id;
  ELSIF p_action = 'reject' THEN
    UPDATE public.quotes SET status = 'rejected', responded_name = v_name, responded_at = now(), response_note = v_note, updated_at = now() WHERE id = q.id;
  ELSE
    RAISE EXCEPTION 'إجراء غير صالح' USING ERRCODE = '22023';
  END IF;
  RETURN jsonb_build_object('status', (SELECT status FROM public.quotes WHERE id = q.id));
END $$;

-- An approved quote becomes an order: create_tailoring_order with the lines
-- every option has and the chosen option's. The deposit as create_tailoring_order takes it.
CREATE OR REPLACE FUNCTION public.convert_quote_to_order(p_quote_id uuid, p_operation_id uuid, p_paid numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
      THEN jsonb_build_object('service_id', l.item_id, 'quantity', l.quantity, 'price', l.price)
      ELSE jsonb_build_object('garment_type', COALESCE(NULLIF(l.garment_type, ''), l.name), 'quantity', l.quantity, 'price', l.price,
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
END $$;

REVOKE ALL ON FUNCTION public.app_quotes_before_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.quote_public_view(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.quote_public_respond(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_public_view(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.quote_public_respond(uuid, text, text, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.convert_quote_to_order(uuid, uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_quote_to_order(uuid, uuid, numeric) TO authenticated;
