-- seen-full-live-audit-2026-12-02-task.md, H1 point 6, M2 and M3.
-- The setup screen saved in separate steps from the browser (user, shop,
-- branch, staff, request): a failure in the middle left half of it written
-- -- the shop that hit tenants_legacy_id_key had its user and branch saved
-- and its shop not. One function: all of it, or none of it.
--
-- SECURITY INVOKER on purpose: it does what the browser did, under the same
-- row security and the same shop triggers (the owner's allow-list, the tax
-- permission guard), in one transaction. It gives the caller nothing new.
--
-- Also here, because these are the statements that had them:
--   M2: the city is saved (it was asked for and dropped).
--   M3: the owner's staff name is left alone (it was overwritten with the
--       shop's name).
-- Rollback: supabase/rollbacks/20270202_complete_onboarding.down.sql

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

REVOKE ALL ON FUNCTION public.complete_onboarding(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_onboarding(jsonb) TO authenticated;
