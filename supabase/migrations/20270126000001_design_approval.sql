-- seen-open-verticals-task.md, wave 3 (item 5): the design approval link.
--
--   * orders.design_*: the design photos sent (a few of the order's own
--     photos), a token for the customer's link, the answer (approved /
--     change requested, a name, the time, a note), and a manager's override.
--   * request_design_approval: the shop picks the design photos and gets
--     the link (orders.edit / orders.create).
--   * design_public_view / design_public_respond: the customer's link, the
--     server's only (service role; it signs the photos' links).
--   * override_design_approval: the owner, admin or manager passes the design
--     by hand, with a reason (an approval by phone), noted in the history.
--   * The gate (a trigger on the stage, so no status function is changed):
--     a specialty order does not move past «اعتماد التصميم» -- except to
--     cancelled -- without the customer's approval or the override.
--
-- Test: supabase/tests/design_approval_test.sql
-- Rollback: supabase/rollbacks/20270126_design_approval.down.sql

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_token uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_images jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_status text CHECK (design_status IS NULL OR design_status IN ('pending', 'approved', 'change_requested'));
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_responded_name text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_responded_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_note text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_override_by uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_override_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS design_override_reason text;
CREATE UNIQUE INDEX IF NOT EXISTS orders_design_token_uq ON public.orders (design_token) WHERE design_token IS NOT NULL;

CREATE OR REPLACE FUNCTION public.request_design_approval(p_order_id uuid, p_images jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_images jsonb;
  v_token uuid;
  v_item text;
BEGIN
  IF v_tenant IS NULL OR NOT (public.app_has_permission('orders.edit') OR public.app_has_permission('orders.create')) THEN
    RAISE EXCEPTION 'لا تملك صلاحية تعديل الطلب' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(images, '[]'::jsonb), design_token INTO v_images, v_token FROM public.orders WHERE id = p_order_id AND tenant_id = v_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  IF p_images IS NULL OR jsonb_typeof(p_images) <> 'array' OR jsonb_array_length(p_images) = 0 OR jsonb_array_length(p_images) > 6 THEN
    RAISE EXCEPTION 'اختر صورة التصميم (حتى 6)' USING ERRCODE = '22023';
  END IF;
  FOR v_item IN SELECT value #>> '{}' FROM jsonb_array_elements(p_images) LOOP
    IF v_item IS NULL OR NOT (v_images ? v_item) THEN
      RAISE EXCEPTION 'صورة ليست من هذا الطلب' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  v_token := COALESCE(v_token, gen_random_uuid());
  UPDATE public.orders
     SET design_token = v_token, design_images = p_images, design_status = 'pending',
         design_responded_name = NULL, design_responded_at = NULL, design_note = NULL, updated_at = now()
   WHERE id = p_order_id;
  RETURN v_token;
END $$;

CREATE OR REPLACE FUNCTION public.design_public_view(p_token uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'shop', jsonb_build_object('name', t.name, 'logo_url', t.logo_url),
    'order', jsonb_build_object('number', o.order_number, 'customer_name', o.customer_name),
    'images', o.design_images,
    'status', o.design_status, 'responded_name', o.design_responded_name, 'responded_at', o.design_responded_at,
    'note', o.design_note)
  FROM public.orders o JOIN public.tenants t ON t.id = o.tenant_id
  WHERE o.design_token = p_token AND o.design_status IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.design_public_respond(p_token uuid, p_action text, p_name text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o record;
  v_name text := btrim(COALESCE(p_name, ''));
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  SELECT id, tenant_id, status, design_status INTO o FROM public.orders WHERE design_token = p_token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'الرابط غير موجود' USING ERRCODE = 'P0002'; END IF;
  IF o.design_status = 'approved' THEN RAISE EXCEPTION 'تم اعتماد التصميم من قبل' USING ERRCODE = '22023'; END IF;
  IF length(v_name) < 2 OR length(v_name) > 120 THEN RAISE EXCEPTION 'الاسم مطلوب' USING ERRCODE = '22023'; END IF;
  IF v_note IS NOT NULL AND length(v_note) > 1000 THEN RAISE EXCEPTION 'الملاحظة طويلة' USING ERRCODE = '22023'; END IF;
  IF p_action = 'approve' THEN
    UPDATE public.orders SET design_status = 'approved', design_responded_name = v_name, design_responded_at = now(), design_note = v_note, updated_at = now()
     WHERE id = o.id;
  ELSIF p_action = 'request_change' THEN
    IF v_note IS NULL THEN RAISE EXCEPTION 'اكتب التعديل المطلوب' USING ERRCODE = '22023'; END IF;
    UPDATE public.orders SET design_status = 'change_requested', design_responded_name = v_name, design_responded_at = now(), design_note = v_note, updated_at = now()
     WHERE id = o.id;
  ELSE
    RAISE EXCEPTION 'إجراء غير صالح' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.order_history (tenant_id, order_id, status, notes, updated_by_name)
  VALUES (o.tenant_id, o.id, o.status,
          CASE WHEN p_action = 'approve' THEN 'اعتمد التصميم: ' ELSE 'طلب تعديل التصميم: ' END || v_name || COALESCE(' — ' || v_note, ''),
          v_name);
  RETURN jsonb_build_object('status', (SELECT design_status FROM public.orders WHERE id = o.id));
END $$;

CREATE OR REPLACE FUNCTION public.override_design_approval(p_order_id uuid, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_staff uuid := public.app_current_staff_id();
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_status order_status;
BEGIN
  IF v_tenant IS NULL OR NOT public.app_has_permission('orders.edit')
     OR COALESCE(public.app_current_role(), '') NOT IN ('owner', 'admin', 'manager') THEN
    RAISE EXCEPTION 'تجاوز اعتماد التصميم للمدير فقط' USING ERRCODE = '42501';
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
END $$;

-- The gate: past «اعتماد التصميم» only with the approval or the override (specialty clothing).
CREATE OR REPLACE FUNCTION public.app_design_gate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_vertical text;
  v_design_sort int;
  v_old_sort int;
  v_new_sort int;
  v_new_phase text;
BEGIN
  SELECT vertical INTO v_vertical FROM public.tenants WHERE id = NEW.tenant_id;
  IF v_vertical IS DISTINCT FROM 'specialty_clothing' THEN RETURN NEW; END IF;
  SELECT sort INTO v_design_sort FROM public.vertical_workflow_stages WHERE vertical_key = v_vertical AND stage_key = 'design_approval';
  IF v_design_sort IS NULL THEN RETURN NEW; END IF;
  SELECT sort, phase INTO v_new_sort, v_new_phase FROM public.vertical_workflow_stages WHERE vertical_key = v_vertical AND stage_key = NEW.status_key;
  SELECT sort INTO v_old_sort FROM public.vertical_workflow_stages WHERE vertical_key = v_vertical AND stage_key = OLD.status_key;
  IF v_new_phase = 'cancelled' OR v_new_sort IS NULL OR v_new_sort <= v_design_sort THEN RETURN NEW; END IF;
  IF v_old_sort IS NOT NULL AND v_old_sort > v_design_sort THEN RETURN NEW; END IF;
  IF COALESCE(NEW.design_status, '') = 'approved' OR NEW.design_override_at IS NOT NULL THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'الطلب يحتاج اعتماد التصميم من العميل، أو تجاوزاً من المدير' USING ERRCODE = '22023';
END $$;
DROP TRIGGER IF EXISTS trg_orders_design_gate ON public.orders;
CREATE TRIGGER trg_orders_design_gate BEFORE UPDATE OF status_key ON public.orders
  FOR EACH ROW WHEN (OLD.status_key IS DISTINCT FROM NEW.status_key) EXECUTE FUNCTION public.app_design_gate();

REVOKE ALL ON FUNCTION public.app_design_gate() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.design_public_view(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.design_public_respond(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.design_public_view(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.design_public_respond(uuid, text, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.request_design_approval(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_design_approval(uuid, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.override_design_approval(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.override_design_approval(uuid, text) TO authenticated;
