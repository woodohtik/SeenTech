-- Rollback of 20270322000000_assistant_analytics.sql (seen-assistant-admin-task.md, phase 2).
-- The platform's edit of a shop goes back to its fields before (a shop's own limit is kept in its column, set
-- in phase 1, and still read by assistant_begin_turn); the analytics call, the bills and the rate go.
DROP FUNCTION IF EXISTS public.assistant_analytics(date, date, uuid);
DROP TABLE IF EXISTS public.assistant_provider_bills;
ALTER TABLE public.assistant_settings DROP COLUMN IF EXISTS usd_to_sar;

-- app_platform_tenant_fields(p_role text)
CREATE OR REPLACE FUNCTION public.app_platform_tenant_fields(p_role text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE p_role
    WHEN 'super_admin' THEN ARRAY['name', 'phone', 'city', 'address',
                                  'vat_number', 'commercial_register', 'national_address',
                                  'assistant_enabled', 'is_test', 'is_showcase']
    WHEN 'support_tech' THEN ARRAY['name', 'phone', 'city', 'address']
    ELSE ARRAY[]::text[]
  END;
$function$;

-- admin_update_tenant_profile(p_tenant_id uuid, p_patch jsonb)
CREATE OR REPLACE FUNCTION public.admin_update_tenant_profile(p_tenant_id uuid, p_patch jsonb)
 RETURNS tenants
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_role text := app_platform_role();
  v_allowed text[];
  v_key text;
  v_old tenants;
  v_new tenants;
  v_changes jsonb := '{}'::jsonb;
  v_phone text;
  v_vat text;
  v_cr text;
BEGIN
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' OR p_patch = '{}'::jsonb THEN
    RAISE EXCEPTION 'ما فيه تعديل' USING ERRCODE = '22023';
  END IF;
  v_allowed := app_platform_tenant_fields(v_role);
  FOR v_key IN SELECT jsonb_object_keys(p_patch) LOOP
    IF NOT v_key = ANY(v_allowed) THEN
      RAISE EXCEPTION 'دورك ما يسمح بتعديل «%» في بيانات المحل', v_key USING ERRCODE = '42501';
    END IF;
  END LOOP;

  SELECT * INTO v_old FROM tenants WHERE id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'المحل غير موجود' USING ERRCODE = '22023';
  END IF;

  IF p_patch ? 'name' AND coalesce(btrim(p_patch ->> 'name'), '') = '' THEN
    RAISE EXCEPTION 'اسم المحل ما يكون فاضي' USING ERRCODE = '22023';
  END IF;
  IF p_patch ? 'phone' THEN
    v_phone := nullif(regexp_replace(coalesce(p_patch ->> 'phone', ''), '[\s-]', '', 'g'), '');
    IF v_phone IS NOT NULL AND v_phone !~ '^\+?[0-9]{9,15}$' THEN
      RAISE EXCEPTION 'رقم الجوال غير صحيح' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF p_patch ? 'vat_number' THEN
    v_vat := nullif(btrim(coalesce(p_patch ->> 'vat_number', '')), '');
    IF v_vat IS NOT NULL AND NOT app_is_valid_saudi_vat(v_vat) THEN
      RAISE EXCEPTION 'الرقم الضريبي غير صحيح: 15 رقم يبدأ وينتهي بـ 3' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF p_patch ? 'commercial_register' THEN
    v_cr := nullif(btrim(coalesce(p_patch ->> 'commercial_register', '')), '');
    IF v_cr IS NOT NULL AND v_cr !~ '^[0-9]{10}$' THEN
      RAISE EXCEPTION 'السجل التجاري 10 أرقام' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF p_patch ? 'national_address' AND jsonb_typeof(p_patch -> 'national_address') NOT IN ('object', 'null') THEN
    RAISE EXCEPTION 'العنوان الوطني غير صحيح' USING ERRCODE = '22023';
  END IF;
  IF p_patch ? 'assistant_enabled' AND jsonb_typeof(p_patch -> 'assistant_enabled') <> 'boolean' THEN
    RAISE EXCEPTION 'قيمة المساعد غير صحيحة' USING ERRCODE = '22023';
  END IF;
  IF p_patch ? 'is_test' AND jsonb_typeof(p_patch -> 'is_test') <> 'boolean' THEN
    RAISE EXCEPTION 'قيمة «محل تجريبي» غير صحيحة' USING ERRCODE = '22023';
  END IF;
  IF p_patch ? 'is_showcase' AND jsonb_typeof(p_patch -> 'is_showcase') <> 'boolean' THEN
    RAISE EXCEPTION 'قيمة «محل عرض» غير صحيحة' USING ERRCODE = '22023';
  END IF;
  IF coalesce((p_patch ->> 'is_showcase')::boolean, false)
     AND NOT (CASE WHEN p_patch ? 'is_test' THEN (p_patch ->> 'is_test')::boolean ELSE coalesce(v_old.is_test, false) END) THEN
    RAISE EXCEPTION '«محل عرض» لمحل تجريبي بس: علّمه «محل تجريبي» أول' USING ERRCODE = '22023';
  END IF;

  UPDATE tenants SET
    name = CASE WHEN p_patch ? 'name' THEN btrim(p_patch ->> 'name') ELSE name END,
    phone = CASE WHEN p_patch ? 'phone' THEN v_phone ELSE phone END,
    city = CASE WHEN p_patch ? 'city' THEN nullif(btrim(coalesce(p_patch ->> 'city', '')), '') ELSE city END,
    address = CASE WHEN p_patch ? 'address' THEN nullif(btrim(coalesce(p_patch ->> 'address', '')), '') ELSE address END,
    vat_number = CASE WHEN p_patch ? 'vat_number' THEN v_vat ELSE vat_number END,
    commercial_register = CASE WHEN p_patch ? 'commercial_register' THEN v_cr ELSE commercial_register END,
    national_address = CASE WHEN p_patch ? 'national_address' THEN nullif(p_patch -> 'national_address', 'null'::jsonb) ELSE national_address END,
    assistant_enabled = CASE WHEN p_patch ? 'assistant_enabled' THEN (p_patch ->> 'assistant_enabled')::boolean ELSE assistant_enabled END,
    is_test = CASE WHEN p_patch ? 'is_test' THEN (p_patch ->> 'is_test')::boolean ELSE is_test END,
    is_showcase = CASE WHEN p_patch ? 'is_test' AND NOT (p_patch ->> 'is_test')::boolean THEN false
                       WHEN p_patch ? 'is_showcase' THEN (p_patch ->> 'is_showcase')::boolean ELSE is_showcase END,
    updated_at = now()
  WHERE id = p_tenant_id
  RETURNING * INTO v_new;

  FOR v_key IN SELECT jsonb_object_keys(p_patch) LOOP
    IF (to_jsonb(v_old) -> v_key) IS DISTINCT FROM (to_jsonb(v_new) -> v_key) THEN
      v_changes := v_changes || jsonb_build_object(v_key, jsonb_build_object('old', to_jsonb(v_old) -> v_key, 'new', to_jsonb(v_new) -> v_key));
    END IF;
  END LOOP;

  IF v_changes <> '{}'::jsonb THEN
    INSERT INTO audit_logs (tenant_id, target_tenant_id, action, type, details, metadata)
    VALUES (p_tenant_id, p_tenant_id, 'tenant_profile_updated', 'system',
            'تعديل بيانات المحل: ' || (SELECT string_agg(k, '، ') FROM jsonb_object_keys(v_changes) k),
            jsonb_build_object('changes', v_changes, 'actor_role', v_role,
                               'actor_name', (SELECT name FROM saas_users WHERE uid = app_current_uid())));
  END IF;
  RETURN v_new;
END;
$function$;
