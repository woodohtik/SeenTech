-- seen-trial-skip-setup-task.md, phase 1: a shop on the free plan starts from «الوصول السريع», without
-- the setup screen; the setup comes later (and is required once the shop subscribes to a paid plan).
--   * app_shop_setup_pending(tenant) (new): whether the shop owner's setup is unfinished, for any member
--     of the shop -- so its manager sees the «أكمل تهيئة حسابك» bar too.
--   * start_trial_shop(vertical, starter) (new): right after sign-up, the owner's activity, its modules and
--     its starter kit; no PIN yet; onboarding_step stays as it is (unfinished). Once only.
--   * complete_onboarding: works the modules out again only when the activity changes in that save --
--     the modules the owner chose while working before the setup are kept. No line removed.
--   * get_session_identity: the shop's row now carries plan_price and setup_pending. No line removed.
-- No table changes. Undo: supabase/rollbacks/20270308_trial_skip_setup.down.sql.

CREATE OR REPLACE FUNCTION public.app_shop_setup_pending(p_tenant uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- True while the shop owner's setup is unfinished (tailor_requests.onboarding_step < 4). Asked
  -- only about the caller's own shop (any active member of it), or by the super admin; else false.
  SELECT CASE
    WHEN NOT (public.app_is_super_admin()
              OR EXISTS (SELECT 1 FROM public.staff s
                          WHERE s.tenant_id = p_tenant AND s.uid = auth.uid()::text AND s.status = 'active'))
      THEN false
    ELSE EXISTS (SELECT 1 FROM public.tailor_requests r JOIN public.tenants t ON t.owner_uid = r.uid
                  WHERE t.id = p_tenant AND COALESCE(r.onboarding_step, 1) < 4)
  END;
$function$;

CREATE OR REPLACE FUNCTION public.start_trial_shop(p_vertical text, p_starter boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid      text := auth.uid()::text;
  v_tenant   uuid;
  v_step     int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '28000';
  END IF;
  -- Runs as its owner, so the readiness trigger on tenants lets it through: the same check here.
  IF NOT EXISTS (SELECT 1 FROM public.verticals WHERE key = p_vertical AND is_active AND readiness = 'ready') THEN
    RAISE EXCEPTION 'هذا النشاط غير متاح: %', p_vertical USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_tenant FROM public.tenants WHERE owner_uid = v_uid ORDER BY created_at LIMIT 1 FOR UPDATE;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'only a shop''s owner starts it' USING ERRCODE = '42501';
  END IF;

  -- Once only: before the shop's first order and while its setup is unfinished.
  SELECT onboarding_step INTO v_step FROM public.tailor_requests WHERE uid = v_uid ORDER BY created_at LIMIT 1;
  IF COALESCE(v_step, 4) >= 4 OR EXISTS (SELECT 1 FROM public.orders WHERE tenant_id = v_tenant) THEN
    RETURN jsonb_build_object('applied', false);
  END IF;

  UPDATE public.tenants SET vertical = p_vertical WHERE id = v_tenant;
  PERFORM public.app_apply_starting_modules();
  IF p_starter THEN
    PERFORM public.apply_vertical_starter();
  END IF;
  -- The PIN is asked when the setup is finished (complete_onboarding sets it again).
  UPDATE public.staff SET must_change_pin = false WHERE tenant_id = v_tenant AND uid = v_uid;
  -- onboarding_step is left as it is: under 4 means «the setup is unfinished».

  RETURN jsonb_build_object('applied', true, 'vertical', p_vertical);
END;
$function$;

REVOKE ALL ON FUNCTION public.app_shop_setup_pending(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_shop_setup_pending(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.start_trial_shop(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_trial_shop(text, boolean) TO authenticated;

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
  v_old_vertical text;
  v_old_modules  jsonb;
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
  -- seen-trial-skip-setup-task.md: the activity and modules before this save (sign-up may have set them).
  SELECT vertical, enabled_modules INTO v_old_vertical, v_old_modules FROM public.tenants WHERE id = v_tenant;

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
  -- seen-trial-skip-setup-task.md: only when the activity changes in this save, or the modules were never
  -- worked out (a new shop, or still the column's default) -- a shop on the free plan works before its
  -- setup, and the modules its owner chose meanwhile are kept.
  IF v_old_vertical IS DISTINCT FROM COALESCE(NULLIF(p->>'vertical', ''), 'mens_tailoring')
     OR v_old_modules IS NULL
     OR v_old_modules = '["pos", "orders", "inventory", "invoicing", "customers"]'::jsonb THEN
    PERFORM public.app_apply_starting_modules();
  END IF;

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

CREATE OR REPLACE FUNCTION public.get_session_identity()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_user jsonb;
  v_staff jsonb;
  v_tenant_id uuid;
  v_role_id uuid;
  v_tenant jsonb;
  v_saas jsonb;
  v_request jsonb;
  v_partner jsonb;
  v_role_key text;
  v_has_pin boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT to_jsonb(u) INTO v_user FROM public.users u WHERE u.id = v_uid;

  -- Explicit columns: pin_hash is not readable by the caller at all.
  SELECT jsonb_build_object(
           'id', s.id, 'uid', s.uid, 'name', s.name, 'email', s.email, 'phone', s.phone,
           'role', s.role, 'role_id', s.role_id, 'branch_id', s.branch_id, 'status', s.status,
           'must_change_pin', s.must_change_pin, 'is_test', s.is_test, 'tenant_id', s.tenant_id,
           'created_at', s.created_at, 'updated_at', s.updated_at,
           'commission_type', s.commission_type, 'commission_value', s.commission_value,
           'has_seen_onboarding', s.has_seen_onboarding, 'commission_balance', s.commission_balance,
           'has_pin', s.has_pin),
         s.tenant_id, s.role_id
    INTO v_staff, v_tenant_id, v_role_id
    FROM public.staff s
   WHERE s.uid = v_uid
   ORDER BY (s.status = 'active') DESC, s.created_at ASC
   LIMIT 1;

  IF v_tenant_id IS NOT NULL THEN
    -- seen-trial-skip-setup-task.md: the plan's price (free = 0) and whether the shop's setup is
    -- unfinished, read here with the shop -- no second request.
    SELECT to_jsonb(t) || jsonb_build_object('plan_price', p.price, 'setup_pending', public.app_shop_setup_pending(t.id))
      INTO v_tenant
      FROM public.tenants t LEFT JOIN public.plans p ON p.id = t.plan_id
     WHERE t.id = v_tenant_id;
    BEGIN
      v_has_pin := EXISTS (SELECT 1 FROM public.staff_ids_with_pin_set(v_tenant_id));
    EXCEPTION WHEN OTHERS THEN
      -- staff_ids_with_pin_set refuses a tenant that is not the caller's
      -- current one; the old client call failed the same way and fell back
      -- to false.
      v_has_pin := false;
    END;
  END IF;

  IF v_role_id IS NOT NULL THEN
    SELECT r.role_key INTO v_role_key FROM public.roles r WHERE r.id = v_role_id;
  END IF;

  SELECT jsonb_build_object('role', su.role, 'is_active', su.is_active)
    INTO v_saas FROM public.saas_users su WHERE su.uid = v_uid;

  SELECT to_jsonb(tr) INTO v_request
    FROM public.tailor_requests tr WHERE tr.uid = v_uid
   ORDER BY tr.created_at ASC LIMIT 1;

  SELECT jsonb_build_object('id', rp.id, 'status', rp.status)
    INTO v_partner FROM public.referral_partners rp WHERE rp.uid = auth.uid();

  RETURN jsonb_build_object(
    'user', v_user,
    'staff', v_staff,
    'tenant', v_tenant,
    'saas_user', v_saas,
    'tailor_request', v_request,
    'referral_partner', v_partner,
    'role_key', v_role_key,
    'has_staff_with_pin', v_has_pin
  );
END;
$function$;
