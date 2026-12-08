-- seen-remove-pos-mens-tailoring-task.md, phase 5 (items 1, 2 and 3): the selling screen
-- («نقطة البيع») becomes the owner's option, and a men's tailoring shop starts without it.
--
-- NOTHING IS LOCKED BY THIS FILE. It adds the functions and the table the lock needs; no
-- existing shop's modules change here. The lock of the existing men's shops is the next
-- file (20270218000001), so that it can be applied on its own, after the safety net is green.
--
--   * app_starting_modules(vertical): the modules a shop starts with. Men's tailoring:
--     orders, inventory, invoicing, customers. Every other activity: those and pos, as today.
--   * app_modules_with_pos(modules, on): a shop's saved modules with pos put in or taken out,
--     everything else as it was (an unsaved list is the five defaults).
--   * set_pos_module(on): the owner's option. The owner only (not an employee who unlocked
--     the owner's device by PIN), written to tenants.enabled_modules and to the shop's
--     operations log (employee_activity_logs) in the same transaction.
--   * complete_onboarding: a new shop's modules follow its activity, at its first setup only.
--   * admin_change_tenant_vertical: a shop whose activity the platform changes (it has no
--     orders) starts again with the modules of the new activity.
--   * pos_module_backup + app_pos_module_lock_apply() / app_pos_module_lock_revert(): the
--     lock of the existing men's shops and its way back, for the next file and its rollback.
--
-- tenants.enabled_modules stays a column the shop cannot write directly
-- (tenants_no_self_billing_escalation): these functions are the only way.
--
-- Lines removed from sensitive functions: none (create_pos_sale, record_order_payment,
-- close_shift and the others are not touched; the selling functions do not check the module,
-- so a sale saved on a device before the lock still syncs after it).
--
-- Rollback: supabase/rollbacks/20270218_pos_module_owner_option.down.sql

CREATE OR REPLACE FUNCTION public.app_starting_modules(p_vertical text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN COALESCE(p_vertical, 'mens_tailoring') = 'mens_tailoring'
              THEN '["orders","inventory","invoicing","customers"]'::jsonb
              ELSE '["pos","orders","inventory","invoicing","customers"]'::jsonb END;
$function$;

CREATE OR REPLACE FUNCTION public.app_modules_with_pos(p_modules jsonb, p_on boolean)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT (CASE WHEN p_on THEN '["pos"]'::jsonb ELSE '[]'::jsonb END)
      || COALESCE((
           SELECT jsonb_agg(to_jsonb(x.m) ORDER BY x.ord)
             FROM jsonb_array_elements_text(
                    CASE WHEN jsonb_typeof(p_modules) = 'array' AND jsonb_array_length(p_modules) > 0
                         THEN p_modules
                         ELSE '["pos","orders","inventory","invoicing","customers"]'::jsonb END
                  ) WITH ORDINALITY AS x(m, ord)
            WHERE x.m <> 'pos'), '[]'::jsonb);
$function$;

-- The owner's option: «بيع المنتجات الجاهزة (نقطة البيع)».
CREATE OR REPLACE FUNCTION public.set_pos_module(p_on boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_tenant     uuid := public.app_current_tenant_id();
  v_uid        text := public.app_current_uid();
  v_acting     uuid := public.app_acting_staff_id();
  v_old        jsonb;
  v_new        jsonb;
  v_staff      uuid;
  v_staff_name text;
BEGIN
  IF p_on IS NULL OR v_tenant IS NULL OR v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = v_tenant AND t.owner_uid = v_uid) THEN
    RAISE EXCEPTION 'تفعيل نقطة البيع وإيقافها لصاحب المحل فقط' USING ERRCODE = '42501';
  END IF;
  -- A PIN session on this device: it must be the owner's own.
  IF v_acting IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.staff s WHERE s.id = v_acting AND s.tenant_id = v_tenant AND s.uid = v_uid) THEN
    RAISE EXCEPTION 'تفعيل نقطة البيع وإيقافها لصاحب المحل فقط' USING ERRCODE = '42501';
  END IF;

  SELECT enabled_modules INTO v_old FROM public.tenants WHERE id = v_tenant FOR UPDATE;
  v_new := public.app_modules_with_pos(v_old, p_on);
  IF v_new IS NOT DISTINCT FROM v_old THEN
    RETURN jsonb_build_object('pos', p_on, 'changed', false, 'enabled_modules', v_new);
  END IF;

  UPDATE public.tenants SET enabled_modules = v_new WHERE id = v_tenant;

  -- The operations log, in the same transaction: no change without its line.
  SELECT s.id, s.name INTO v_staff, v_staff_name FROM public.staff s WHERE s.tenant_id = v_tenant AND s.uid = v_uid ORDER BY s.created_at LIMIT 1;
  INSERT INTO public.employee_activity_logs (tenant_id, staff_id, staff_name, action, details, previous_value, new_value, occurred_at)
  VALUES (v_tenant, v_staff, COALESCE(v_staff_name, 'Owner'), 'pos_module_change',
          CASE WHEN p_on THEN 'تفعيل بيع المنتجات الجاهزة (نقطة البيع)' ELSE 'إيقاف بيع المنتجات الجاهزة (نقطة البيع)' END,
          jsonb_build_object('enabled_modules', v_old), jsonb_build_object('enabled_modules', v_new), now());

  RETURN jsonb_build_object('pos', p_on, 'changed', true, 'enabled_modules', v_new);
END;
$function$;

REVOKE ALL ON FUNCTION public.set_pos_module(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_pos_module(boolean) TO authenticated;

-- A shop still being set up gets the modules of its activity. Once its setup is finished,
-- or once it has an order, its modules are the owner's choice (set_pos_module) and this
-- does nothing: calling it again changes no shop that is already working.
CREATE OR REPLACE FUNCTION public.app_apply_starting_modules()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid      text := auth.uid()::text;
  v_tenant   uuid;
  v_vertical text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.tailor_requests r WHERE r.uid = v_uid AND r.onboarding_step >= 4) THEN
    RETURN;
  END IF;
  SELECT t.id, t.vertical INTO v_tenant, v_vertical FROM public.tenants t WHERE t.owner_uid = v_uid ORDER BY t.created_at LIMIT 1;
  IF v_tenant IS NULL OR EXISTS (SELECT 1 FROM public.orders o WHERE o.tenant_id = v_tenant) THEN
    RETURN;
  END IF;
  UPDATE public.tenants SET enabled_modules = public.app_starting_modules(v_vertical) WHERE id = v_tenant;
END;
$function$;

REVOKE ALL ON FUNCTION public.app_apply_starting_modules() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_apply_starting_modules() TO authenticated;

-- From supabase/schema/functions/complete_onboarding.sql, with one added call.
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
         is_tax_enabled = v_registered,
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
$function$;;

-- From supabase/schema/functions/admin_change_tenant_vertical.sql: the UPDATE also sets the modules.
CREATE OR REPLACE FUNCTION public.admin_change_tenant_vertical(p_tenant_id uuid, p_vertical text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_old    text;
  v_name   text;
  v_orders int;
  v_email  text;
BEGIN
  IF NOT public.app_is_super_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.verticals WHERE key = p_vertical AND is_active) THEN
    RAISE EXCEPTION 'نشاط غير معروف: %', p_vertical USING ERRCODE = '22023';
  END IF;

  SELECT vertical, name INTO v_old, v_name FROM public.tenants WHERE id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'المحل غير موجود' USING ERRCODE = '22023';
  END IF;
  IF v_old = p_vertical THEN
    RETURN jsonb_build_object('changed', false, 'vertical', v_old);
  END IF;

  SELECT count(*) INTO v_orders FROM public.orders WHERE tenant_id = p_tenant_id;
  IF v_orders > 0 THEN
    RAISE EXCEPTION 'لا يمكن تغيير نشاط محل لديه طلبات (%) -- مراحل طلباته وحالاتها من النشاط الحالي', v_orders
      USING ERRCODE = '23514', HINT = 'tenant_has_orders';
  END IF;

  -- seen-remove-pos-mens-tailoring-task.md, phase 5: the shop has no orders (checked above), so it
  -- starts again with the modules of its new activity -- a fabric store that was a men's shop gets
  -- its selling screen, a men's shop that was a fabric store starts without it.
  UPDATE public.tenants SET vertical = p_vertical, enabled_modules = public.app_starting_modules(p_vertical) WHERE id = p_tenant_id;

  SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
  INSERT INTO public.saas_security_logs (user_id, user_email, action, details, occurred_at)
  VALUES (auth.uid()::text, v_email, 'change_tenant_vertical',
          format('tenant %s (%s): %s -> %s', p_tenant_id, v_name, v_old, p_vertical), now());

  RETURN jsonb_build_object('changed', true, 'from', v_old, 'to', p_vertical);
END;
$function$;;

-- What each men's shop had before the lock, so the lock can be undone exactly.
CREATE TABLE IF NOT EXISTS public.pos_module_backup (
  tenant_id       uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled_modules jsonb,
  kept_pos        boolean NOT NULL,
  saved_at        timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.pos_module_backup IS
  'seen-remove-pos-mens-tailoring-task.md, phase 5: tenants.enabled_modules of each men''s tailoring shop as it was before the selling screen was locked, for app_pos_module_lock_revert(). The platform only.';
ALTER TABLE public.pos_module_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pos_module_backup FROM PUBLIC, anon, authenticated;

-- The lock: every men's tailoring shop gets its modules written out. The selling screen
-- stays for a shop that sold from it in the last 90 days, and is taken from the others.
-- No other activity is read or written. Run again, it keeps the first saved values.
CREATE OR REPLACE FUNCTION public.app_pos_module_lock_apply()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_kept   int;
  v_locked int;
BEGIN
  INSERT INTO public.pos_module_backup (tenant_id, enabled_modules, kept_pos)
  SELECT t.id, t.enabled_modules,
         EXISTS (SELECT 1 FROM public.orders o
                  WHERE o.tenant_id = t.id AND o.kind = 'pos_sale' AND o.created_at >= now() - interval '90 days')
    FROM public.tenants t
   WHERE t.vertical = 'mens_tailoring'
  ON CONFLICT (tenant_id) DO NOTHING;

  UPDATE public.tenants t
     SET enabled_modules = public.app_modules_with_pos(b.enabled_modules, b.kept_pos)
    FROM public.pos_module_backup b
   WHERE b.tenant_id = t.id AND t.vertical = 'mens_tailoring';

  SELECT count(*) FILTER (WHERE b.kept_pos), count(*) FILTER (WHERE NOT b.kept_pos)
    INTO v_kept, v_locked
    FROM public.pos_module_backup b JOIN public.tenants t ON t.id = b.tenant_id AND t.vertical = 'mens_tailoring';
  RETURN jsonb_build_object('mens_shops', v_kept + v_locked, 'kept_pos', v_kept, 'locked', v_locked);
END;
$function$;

-- The way back: every shop gets exactly the value saved for it. A men's shop that began
-- after the lock (nothing saved for it) gets the selling screen, as every shop had before.
CREATE OR REPLACE FUNCTION public.app_pos_module_lock_revert()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_restored int;
  v_new      int;
BEGIN
  UPDATE public.tenants t
     SET enabled_modules = b.enabled_modules
    FROM public.pos_module_backup b
   WHERE b.tenant_id = t.id AND b.enabled_modules IS NOT NULL;
  GET DIAGNOSTICS v_restored = ROW_COUNT;

  UPDATE public.tenants t
     SET enabled_modules = public.app_modules_with_pos(t.enabled_modules, true)
   WHERE t.vertical = 'mens_tailoring'
     AND NOT EXISTS (SELECT 1 FROM public.pos_module_backup b WHERE b.tenant_id = t.id)
     AND NOT (t.enabled_modules @> '["pos"]'::jsonb);
  GET DIAGNOSTICS v_new = ROW_COUNT;

  DELETE FROM public.pos_module_backup;
  RETURN jsonb_build_object('restored', v_restored, 'given_back_to_new_shops', v_new);
END;
$function$;

REVOKE ALL ON FUNCTION public.app_pos_module_lock_apply() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.app_pos_module_lock_revert() FROM PUBLIC, anon, authenticated;
