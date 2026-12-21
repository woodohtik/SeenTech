-- seen-admin-tenant-page-task.md, phase 1: the shop's own page in the platform admin.
--
-- One page for a shop (/admin/tailors/:tenantId) in place of the window, the drawer and the analytics
-- page. Its numbers come from the database in one call, a tab's own rows from one more when it opens
-- (admin_tenant_section), its timeline from another, and its edits go
-- through one function that knows who may change what (the task's question 1):
--
--   | field group                                    | super_admin | support_tech | billing_admin | sales |
--   | profile: name, phone, city, address            | yes         | yes          |               |       |
--   | legal: vat_number, commercial_register,        | yes         |              |               |       |
--   |        national_address                        |             |              |               |       |
--   | platform: assistant_enabled, is_test           | yes         |              |               |       |
--   | a note on the shop                             | yes         | yes          | yes           | yes   |
--
-- The same table is src/shared/platformPermissions.json; platformPermissions.test.ts holds the two
-- together (app_platform_tenant_fields below). The shop's kind (vertical) keeps its own function,
-- admin_change_tenant_vertical (super admin; it refuses a shop with orders).
--
-- New things only: nothing is dropped or rewritten. The founder applies this on production before
-- the merge.

-- «مبيعات»: the team page has offered it for months (SaaSTeamManagement.tsx), the type never had it,
-- so such a member could not be saved. Added, not renamed: the three others stay as they are.
ALTER TYPE public.saas_user_role ADD VALUE IF NOT EXISTS 'sales';

-- 1. The platform member's role, under the same terms as app_is_platform_billing: active, and in a
--    two-factor session when two-factor is on. NULL for anyone else (a shop's owner or staff).
CREATE OR REPLACE FUNCTION public.app_platform_role()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := app_current_uid();
  v_role text;
BEGIN
  IF v_uid IS NULL THEN RETURN NULL; END IF;
  SELECT role::text INTO v_role FROM saas_users
   WHERE uid = v_uid AND is_active = true
     AND (mfa_enabled IS NOT TRUE OR coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'aal', '') = 'aal2');
  RETURN v_role;
END;
$function$;

REVOKE ALL ON FUNCTION public.app_platform_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_platform_role() TO authenticated;

-- The fields of a shop each role may change from its page (question 1). One list, read by the
-- update below and matched by the front end's test against src/shared/platformPermissions.json.
CREATE OR REPLACE FUNCTION public.app_platform_tenant_fields(p_role text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE p_role
    WHEN 'super_admin' THEN ARRAY['name', 'phone', 'city', 'address',
                                  'vat_number', 'commercial_register', 'national_address',
                                  'assistant_enabled', 'is_test']
    WHEN 'support_tech' THEN ARRAY['name', 'phone', 'city', 'address']
    ELSE ARRAY[]::text[]
  END;
$function$;

REVOKE ALL ON FUNCTION public.app_platform_tenant_fields(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_platform_tenant_fields(text) TO authenticated;

-- 5. The team's notes on a shop: a record, so read and add only -- never changed, never removed.
CREATE TABLE IF NOT EXISTS public.saas_tenant_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  author_uid text NOT NULL,
  author_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saas_tenant_notes_tenant_created ON public.saas_tenant_notes (tenant_id, created_at DESC);

ALTER TABLE public.saas_tenant_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_tenant_notes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.saas_tenant_notes FROM anon, authenticated;
GRANT SELECT, INSERT ON public.saas_tenant_notes TO authenticated;

DROP POLICY IF EXISTS saas_tenant_notes_platform_read ON public.saas_tenant_notes;
CREATE POLICY saas_tenant_notes_platform_read ON public.saas_tenant_notes
  FOR SELECT TO authenticated USING (public.app_platform_role() IS NOT NULL);
DROP POLICY IF EXISTS saas_tenant_notes_platform_add ON public.saas_tenant_notes;
CREATE POLICY saas_tenant_notes_platform_add ON public.saas_tenant_notes
  FOR INSERT TO authenticated WITH CHECK (public.app_platform_role() IS NOT NULL);

-- Who wrote it is the caller, whatever the browser sent.
CREATE OR REPLACE FUNCTION public.saas_tenant_notes_author()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.author_uid := coalesce(app_current_uid(), NEW.author_uid);
  NEW.author_name := (SELECT name FROM saas_users WHERE uid = NEW.author_uid);
  NEW.body := btrim(NEW.body);
  NEW.created_at := now();
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.saas_tenant_notes_author() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS saas_tenant_notes_author ON public.saas_tenant_notes;
CREATE TRIGGER saas_tenant_notes_author BEFORE INSERT ON public.saas_tenant_notes
  FOR EACH ROW EXECUTE FUNCTION public.saas_tenant_notes_author();

-- 2. The page: the shop, its counts, 60 days of sales (30 drawn, 30 before them to compare), its last
--    activity, how ready it is, its orders by status and what it used in 30 days. Read only, for the
--    four platform roles; no secrets (the ZATCA keys are in their own table) and nothing about the
--    shop's own customers but how many there are.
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
      'is_test', t.is_test, 'vertical', t.vertical, 'enabled_modules', t.enabled_modules,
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

REVOKE ALL ON FUNCTION public.admin_get_tenant_page(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_tenant_page(uuid) TO authenticated;

-- 2b. A tab's own data, read when the tab opens (team, subscription, support): staff, branches,
--     payments, requests and support sessions are readable straight from their tables by the super
--     admin only, and the page is for the four roles. Read only; the shop's staff by name and role,
--     never its customers.
CREATE OR REPLACE FUNCTION public.admin_tenant_section(p_tenant_id uuid, p_section text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF app_platform_role() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_section = 'team' THEN
    RETURN jsonb_build_object(
      'staff', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                  'id', s.id, 'name', s.name, 'role', s.role, 'status', s.status, 'branch', b.name,
                  'login', CASE WHEN s.has_pin THEN 'pin' WHEN s.uid IS NOT NULL THEN 'email' ELSE 'none' END,
                  'last_seen', (SELECT max(l.occurred_at) FROM employee_activity_logs l WHERE l.staff_id = s.id),
                  'actions_7d', (SELECT count(*) FROM employee_activity_logs l WHERE l.staff_id = s.id AND l.occurred_at >= now() - interval '7 days'))
                  ORDER BY (s.role = 'owner') DESC, s.created_at), '[]'::jsonb)
                  FROM staff s LEFT JOIN branches b ON b.id = s.branch_id WHERE s.tenant_id = p_tenant_id),
      'branches', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                  'id', b.id, 'name', b.name, 'location', b.location, 'is_main', b.is_main, 'is_active', b.is_active,
                  'staff', (SELECT count(*) FROM staff s WHERE s.branch_id = b.id AND s.status = 'active'))
                  ORDER BY b.is_main DESC, b.created_at), '[]'::jsonb)
                  FROM branches b WHERE b.tenant_id = p_tenant_id));
  ELSIF p_section = 'subscription' THEN
    RETURN jsonb_build_object(
      'payments', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                  'created_at', p.created_at, 'plan_name', p.plan_name, 'amount', p.amount, 'method', p.payment_method,
                  'receipt', p.receipt_number, 'period_start', p.period_start, 'period_end', p.period_end)
                  ORDER BY p.created_at DESC), '[]'::jsonb)
                  FROM saas_subscription_payments p WHERE p.tenant_id = p_tenant_id),
      'requests', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                  'created_at', r.created_at, 'plan_name', r.plan_name, 'amount', r.amount, 'status', r.status,
                  'method', r.payment_method)
                  ORDER BY r.created_at DESC), '[]'::jsonb)
                  FROM subscription_requests r WHERE r.tenant_id = p_tenant_id));
  ELSIF p_section = 'support' THEN
    RETURN jsonb_build_object(
      'sessions', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                  'name', ss.saas_user_name, 'role', su.role, 'access', ss.access_type, 'started_at', ss.started_at,
                  'ended_at', ss.ended_at, 'minutes', ss.duration_minutes)
                  ORDER BY ss.started_at DESC), '[]'::jsonb)
                  FROM support_sessions ss LEFT JOIN saas_users su ON su.uid = ss.saas_user_id::text
                 WHERE ss.tenant_id = p_tenant_id));
  END IF;
  RAISE EXCEPTION 'قسم غير معروف: %', p_section USING ERRCODE = '22023';
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_tenant_section(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_tenant_section(uuid, text) TO authenticated;

-- 3. One timeline for the shop, newest first, a page at a time (p_before): what the shop did, what the
--    team did to it, its subscription and payments, and the support sessions. A line is a key and its
--    parameters (the front end words it); nothing names one of the shop's customers.
--    Kinds: shop, admin, money, support.
CREATE OR REPLACE FUNCTION public.admin_tenant_timeline(p_tenant_id uuid, p_kinds text[] DEFAULT NULL,
                                                        p_before timestamptz DEFAULT NULL, p_limit integer DEFAULT 30)
 RETURNS TABLE(kind text, title_key text, params jsonb, actor_name text, actor_role text, occurred_at timestamptz)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_before timestamptz := coalesce(p_before, 'infinity'::timestamptz);
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
  v_all boolean := p_kinds IS NULL OR cardinality(p_kinds) = 0;
BEGIN
  IF app_platform_role() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT u.kind, u.title_key, u.params, u.actor_name, u.actor_role, u.occurred_at FROM (
    -- The shop: its people's actions (the action only: details can name a customer).
    (SELECT 'shop'::text AS kind, ('activity.' || l.action) AS title_key,
            jsonb_strip_nulls(jsonb_build_object('branch', l.branch_name)) AS params,
            l.staff_name AS actor_name, s.role::text AS actor_role, l.occurred_at
       FROM employee_activity_logs l LEFT JOIN staff s ON s.id = l.staff_id
      WHERE (v_all OR 'shop' = ANY(p_kinds)) AND l.tenant_id = p_tenant_id AND l.occurred_at < v_before
      ORDER BY l.occurred_at DESC LIMIT v_limit)
    UNION ALL
    -- Its orders: the number and the amount, never the customer.
    (SELECT 'shop', 'order_created', jsonb_build_object('number', o.order_number, 'total', o.total_amount),
            s.name, s.role::text, o.created_at
       FROM orders o LEFT JOIN staff s ON s.id = o.created_by
      WHERE (v_all OR 'shop' = ANY(p_kinds)) AND o.tenant_id = p_tenant_id AND o.created_at < v_before
      ORDER BY o.created_at DESC LIMIT v_limit)
    UNION ALL
    (SELECT 'shop', 'tenant_created', '{}'::jsonb, NULL::text, 'owner', t.created_at
       FROM tenants t
      WHERE (v_all OR 'shop' = ANY(p_kinds)) AND t.id = p_tenant_id AND t.created_at < v_before)
    UNION ALL
    -- The team: what a platform member did to this shop.
    (SELECT 'admin', ('audit.' || a.action), coalesce(a.metadata, '{}'::jsonb),
            coalesce(su.name, a.performed_by_email::text), su.role::text, a.occurred_at
       FROM audit_logs a JOIN saas_users su ON su.uid = a.performed_by
      WHERE (v_all OR 'admin' = ANY(p_kinds)) AND coalesce(a.target_tenant_id, a.tenant_id) = p_tenant_id
        AND a.occurred_at < v_before
      ORDER BY a.occurred_at DESC LIMIT v_limit)
    UNION ALL
    (SELECT 'admin', 'note_added', jsonb_build_object('body', n.body), n.author_name, su.role::text, n.created_at
       FROM saas_tenant_notes n LEFT JOIN saas_users su ON su.uid = n.author_uid
      WHERE (v_all OR 'admin' = ANY(p_kinds)) AND n.tenant_id = p_tenant_id AND n.created_at < v_before
      ORDER BY n.created_at DESC LIMIT v_limit)
    UNION ALL
    -- Money: payments, and the requests to subscribe.
    (SELECT 'money', 'payment', jsonb_strip_nulls(jsonb_build_object('amount', p.amount, 'plan', p.plan_name,
            'receipt', p.receipt_number, 'method', p.payment_method)), NULL::text, NULL::text, p.created_at
       FROM saas_subscription_payments p
      WHERE (v_all OR 'money' = ANY(p_kinds)) AND p.tenant_id = p_tenant_id AND p.created_at < v_before
      ORDER BY p.created_at DESC LIMIT v_limit)
    UNION ALL
    (SELECT 'money', ('subscription_request.' || coalesce(r.status, 'pending')),
            jsonb_strip_nulls(jsonb_build_object('amount', r.amount, 'plan', r.plan_name)), NULL::text, 'owner', r.created_at
       FROM subscription_requests r
      WHERE (v_all OR 'money' = ANY(p_kinds)) AND r.tenant_id = p_tenant_id AND r.created_at < v_before
      ORDER BY r.created_at DESC LIMIT v_limit)
    UNION ALL
    -- Support: the sessions, and the requests the shop answered.
    (SELECT 'support', 'support_session', jsonb_strip_nulls(jsonb_build_object('access', ss.access_type, 'minutes', ss.duration_minutes)),
            ss.saas_user_name, su.role::text, ss.started_at
       FROM support_sessions ss LEFT JOIN saas_users su ON su.uid = ss.saas_user_id::text
      WHERE (v_all OR 'support' = ANY(p_kinds)) AND ss.tenant_id = p_tenant_id AND ss.started_at < v_before
      ORDER BY ss.started_at DESC LIMIT v_limit)
    UNION ALL
    (SELECT 'support', ('support_request.' || coalesce(q.status, 'pending')), '{}'::jsonb,
            q.saas_user_name, su.role::text, q.requested_at
       FROM support_access_requests q LEFT JOIN saas_users su ON su.uid = q.saas_user_id::text
      WHERE (v_all OR 'support' = ANY(p_kinds)) AND q.tenant_id = p_tenant_id AND q.requested_at < v_before
      ORDER BY q.requested_at DESC LIMIT v_limit)
  ) u
  WHERE u.occurred_at IS NOT NULL
  ORDER BY u.occurred_at DESC
  LIMIT v_limit;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_tenant_timeline(uuid, text[], timestamptz, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_tenant_timeline(uuid, text[], timestamptz, integer) TO authenticated;

-- 4. An edit from the page: only the fields the caller's role may change (any other field refuses the
--    whole edit), checked, and written to the audit log with the old and new value of each field.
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

REVOKE ALL ON FUNCTION public.admin_update_tenant_profile(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_tenant_profile(uuid, jsonb) TO authenticated;
