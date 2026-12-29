-- seen-showcase-shop-task.md, phase 1: «محل عرض» (tenants.is_showcase).
--
-- A shop shown to customers ("سين للخياطة") is a test shop (is_test: out of the platform's figures, nothing
-- to ZATCA) that should not look like one. is_showcase says so, and the app hides for it (question 4): the
-- test-data tools, the trial counter and the subscription notices, the «مبروك» cards, the first-order
-- guide and «أكمل التهيئة». It changes no account, permission or invoice. WhatsApp is not opened and the
-- tracking page's push is not sent for it (the app and the server).
--
-- * The column: false for every shop, and only on a test shop (the CHECK).
-- * Who sets it: the super admin, from the shop's page (app_platform_tenant_fields and
--   admin_update_tenant_profile, redefined from supabase/schema/functions/). The owner cannot: the
--   self-edit guard (tenants_no_self_billing_escalation) lets through an allow-list of columns, and this
--   one is not on it -- the same guard is_test has.
-- * «محل تجريبي» off takes «محل عرض» off in the same edit, so the CHECK never stops it.
--
-- New things only: a column with a default, a CHECK every row meets, three functions redefined.
-- Rollback: supabase/rollbacks/20270314_tenant_is_showcase.down.sql.

ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS is_showcase boolean NOT NULL DEFAULT false;
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_showcase_is_test;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_showcase_is_test CHECK (NOT is_showcase OR is_test);
COMMENT ON COLUMN public.tenants.is_showcase IS
  'seen-showcase-shop-task.md: a test shop shown to customers; the app hides the trial and test tools for it. Super admin only.';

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

CREATE OR REPLACE FUNCTION public.admin_get_tenant_page(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_role text := app_platform_role();
  t tenants;
  v_today date := (now() AT TIME ZONE 'Asia/Riyadh')::date;
  v_since timestamptz := now() - interval '30 days';
BEGIN
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM tenants WHERE id = p_tenant_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'role', v_role,
    'fields', to_jsonb(app_platform_tenant_fields(v_role)),
    'tenant', jsonb_build_object(
      'id', t.id, 'legacy_id', t.legacy_id, 'customer_id', t.customer_id, 'name', t.name,
      'owner_email', t.owner_email, 'phone', t.phone, 'address', t.address, 'city', t.city,
      'postal_code', t.postal_code, 'vat_number', t.vat_number, 'commercial_register', t.commercial_register,
      'national_address', t.national_address, 'status', t.status, 'plan_id', t.plan_id,
      'subscription_status', t.subscription_status, 'trial_started_at', t.trial_started_at,
      'trial_ends_at', t.trial_ends_at, 'subscription_end_date', t.subscription_end_date,
      'locked_at', t.locked_at, 'purge_at', t.purge_at, 'trashed_at', t.trashed_at, 'is_trial', t.is_trial,
      'is_test', t.is_test, 'is_showcase', t.is_showcase, 'vertical', t.vertical, 'enabled_modules', t.enabled_modules,
      'assistant_enabled', t.assistant_enabled, 'is_tax_enabled', t.is_tax_enabled, 'logo_url', t.logo_url,
      'referral_code', t.referral_code, 'measurement_unit', t.measurement_unit, 'created_at', t.created_at),
    'counts', jsonb_build_object(
      'customers', (SELECT count(*) FROM customers WHERE tenant_id = p_tenant_id),
      'customers_new_7d', (SELECT count(*) FROM customers WHERE tenant_id = p_tenant_id AND created_at >= now() - interval '7 days'),
      'staff', (SELECT count(*) FROM staff WHERE tenant_id = p_tenant_id AND status = 'active'),
      'staff_active_7d', (SELECT count(DISTINCT staff_id) FROM employee_activity_logs
                           WHERE tenant_id = p_tenant_id AND staff_id IS NOT NULL AND occurred_at >= now() - interval '7 days'),
      'branches', (SELECT count(*) FROM branches WHERE tenant_id = p_tenant_id AND is_active IS NOT FALSE)),
    'series', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('day', d.day::date, 'sales', coalesce(o.sales, 0), 'orders', coalesce(o.orders, 0)) ORDER BY d.day), '[]'::jsonb)
        FROM generate_series(v_today - 59, v_today, interval '1 day') AS d(day)
        LEFT JOIN (
          SELECT (created_at AT TIME ZONE 'Asia/Riyadh')::date AS day, sum(total_amount) AS sales, count(*) AS orders
            FROM orders
           WHERE tenant_id = p_tenant_id AND status <> 'cancelled'
             AND created_at >= ((v_today - 59)::timestamp AT TIME ZONE 'Asia/Riyadh')
           GROUP BY 1
        ) o ON o.day = d.day::date),
    'last_activity_at', (SELECT max(occurred_at) FROM employee_activity_logs WHERE tenant_id = p_tenant_id),
    -- What the analytics page read from the browser (super admin only): who worked in the last two
    -- hours, and a closed shift's average length over 30 days (it read columns shifts never had).
    'presence', jsonb_build_object(
      'active_now', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', a.staff_name, 'last_seen', a.last_seen) ORDER BY a.last_seen DESC), '[]'::jsonb)
                       FROM (SELECT staff_id, max(staff_name) AS staff_name, max(occurred_at) AS last_seen
                               FROM employee_activity_logs
                              WHERE tenant_id = p_tenant_id AND staff_id IS NOT NULL AND occurred_at >= now() - interval '2 hours'
                              GROUP BY staff_id ORDER BY 3 DESC LIMIT 10) a),
      'shift_hours_30d', (SELECT round(avg(extract(epoch FROM end_time - start_time) / 3600)::numeric, 1)
                            FROM shifts
                           WHERE tenant_id = p_tenant_id AND end_time IS NOT NULL AND start_time >= v_since
                             AND end_time > start_time AND end_time - start_time < interval '24 hours')),
    'readiness', jsonb_build_object(
      'profile_complete', coalesce(btrim(t.name), '') <> '' AND coalesce(btrim(t.phone), '') <> ''
                          AND coalesce(btrim(t.city), '') <> '' AND coalesce(btrim(t.address), '') <> '',
      'has_customers', EXISTS (SELECT 1 FROM customers WHERE tenant_id = p_tenant_id),
      'has_orders', EXISTS (SELECT 1 FROM orders WHERE tenant_id = p_tenant_id),
      'has_shift', EXISTS (SELECT 1 FROM shifts WHERE tenant_id = p_tenant_id),
      'has_staff', (SELECT count(*) FROM staff WHERE tenant_id = p_tenant_id AND status = 'active') > 1,
      'has_vat', coalesce(btrim(t.vat_number), '') <> '',
      'zatca_linked', EXISTS (SELECT 1 FROM zatca_credentials WHERE tenant_id = p_tenant_id AND csid_type = 'production')),
    'orders_by_status', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('status', s.status, 'count', s.n) ORDER BY s.n DESC), '[]'::jsonb)
        FROM (SELECT status::text AS status, count(*) AS n FROM orders WHERE tenant_id = p_tenant_id GROUP BY 1) s),
    'usage', jsonb_build_object(
      'orders', (SELECT count(*) FROM orders WHERE tenant_id = p_tenant_id AND created_at >= v_since),
      'invoices', (SELECT count(*) FROM tax_invoices WHERE tenant_id = p_tenant_id AND coalesce(issued_at, created_at) >= v_since),
      -- WhatsApp goes out through wa.me from the shop's own phone: nothing records it. Not a zero.
      'whatsapp', NULL,
      'assistant', (SELECT coalesce(sum(message_count), 0) FROM assistant_usage_daily
                     WHERE tenant_id = p_tenant_id::text AND usage_date >= (v_today - 29)),
      'stock_moves', (SELECT count(*) FROM stock_ledger WHERE tenant_id = p_tenant_id AND created_at >= v_since))
  );
END;
$function$;
