-- seen-superadmin-audit-2026-12-10-task.md, phase 2 item 8 (with phase 1 item 1,
-- phase 2 items 9 and 10): the super admin's fixes in the database.
-- Every function here starts from its file in supabase/schema/functions/ (the
-- latest version); only the lines marked "(audit)" change.
--
--  1. get_saas_revenue_report (Q3): MRR and the paying shops count only a
--     shop with a payment in saas_subscription_payments covering today, at the
--     payment's own amount over its period's months -- not a paid plan with
--     subscription_status 'active' alone. Also: last month's MRR (the growth
--     figure), ARR and ARPU, and the shops on a paid plan with no payment.
--  2. admin_extend_trial (M4): takes a reason (required) and records it.
--  3. enforce_staff_plan_limit (Q2): max_staff <= 0 means no limit, as for
--     orders.
--  4. prevent_tax_invoice_tamper (Q6): the super admin's own change to an
--     issued tax invoice is allowed for a test shop (is_test) only. The
--     system's paths (definer functions: payment sync, the archived permanent
--     deletion) are as before.
--  5. billing_admin (M11): approve_subscription_request and
--     reject_subscription_request accept it, and it reads the requests.
--  6. Two-factor (Q7): the date it becomes required (seven days from this
--     migration), readable by the platform's team.
-- No data is deleted; nothing here drops a column.

-- 0. The platform's billing staff: the super admin or the billing admin, under
--    the same two-factor rule as app_is_super_admin.
CREATE OR REPLACE FUNCTION public.app_is_platform_billing()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := app_current_uid();
BEGIN
  IF v_uid IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM saas_users
     WHERE uid = v_uid AND role IN ('super_admin', 'billing_admin') AND is_active = true
       AND (mfa_enabled IS NOT TRUE OR coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'aal', '') = 'aal2'));
END;
$function$;
REVOKE ALL ON FUNCTION public.app_is_platform_billing() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_is_platform_billing() TO authenticated, service_role;

-- 1. get_saas_revenue_report
CREATE OR REPLACE FUNCTION public.get_saas_revenue_report()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total_revenue numeric;
  v_monthly jsonb;
  v_mrr numeric;
  v_paying int;
  v_mrr_prev numeric;  -- (audit)
  v_unpaid jsonb;      -- (audit)
BEGIN
  IF NOT app_is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: super admin only';
  END IF;
  -- P6 (PLATFORM-18): Seen's revenue is what shops paid Seen.
  SELECT COALESCE(SUM(sp.amount), 0) INTO v_total_revenue
    FROM saas_subscription_payments sp
    LEFT JOIN tenants t ON t.id = sp.tenant_id
   WHERE NOT COALESCE(t.is_test, false);
  SELECT COALESCE(jsonb_agg(m ORDER BY m.month_start), '[]'::jsonb) INTO v_monthly
  FROM (
    SELECT date_trunc('month', sp.created_at AT TIME ZONE 'Asia/Riyadh') AS month_start,
           SUM(sp.amount) AS revenue
    FROM saas_subscription_payments sp
    LEFT JOIN tenants t ON t.id = sp.tenant_id
    WHERE NOT COALESCE(t.is_test, false)
      AND sp.created_at >= (date_trunc('month', now() AT TIME ZONE 'Asia/Riyadh') - interval '11 months') AT TIME ZONE 'Asia/Riyadh'
    GROUP BY date_trunc('month', sp.created_at AT TIME ZONE 'Asia/Riyadh')
  ) m;
  -- (audit) Q3: a shop pays when a payment covers the day -- its amount over its
  -- period's months (a year's 999 is 83.25 a month), not today's plan price.
  SELECT COALESCE(SUM(sp.amount / GREATEST(1, round(extract(epoch FROM (sp.period_end - sp.period_start)) / 2629800.0))), 0),
         count(DISTINCT sp.tenant_id)
    INTO v_mrr, v_paying
    FROM saas_subscription_payments sp JOIN tenants t ON t.id = sp.tenant_id
   WHERE sp.period_start <= now() AND sp.period_end > now()
     AND NOT COALESCE(t.is_test, false) AND t.trashed_at IS NULL;
  -- (audit) The same a month ago, for the growth figure.
  SELECT COALESCE(SUM(sp.amount / GREATEST(1, round(extract(epoch FROM (sp.period_end - sp.period_start)) / 2629800.0))), 0)
    INTO v_mrr_prev
    FROM saas_subscription_payments sp JOIN tenants t ON t.id = sp.tenant_id
   WHERE sp.period_start <= now() - interval '1 month' AND sp.period_end > now() - interval '1 month'
     AND NOT COALESCE(t.is_test, false) AND t.trashed_at IS NULL;
  -- (audit) A shop on a paid plan, active, with no payment covering the day: shown, not counted.
  SELECT COALESCE(jsonb_agg(t.id ORDER BY t.name), '[]'::jsonb) INTO v_unpaid
    FROM tenants t JOIN plans p ON p.id = t.plan_id
   WHERE COALESCE(p.price, 0) > 0 AND t.subscription_status = 'active' AND NOT COALESCE(t.is_trial, false)
     AND NOT COALESCE(t.is_test, false) AND t.trashed_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM saas_subscription_payments sp
                      WHERE sp.tenant_id = t.id AND sp.period_start <= now() AND sp.period_end > now());
  RETURN jsonb_build_object('total_revenue', v_total_revenue, 'monthly', v_monthly, 'mrr', round(v_mrr, 2), 'paying_shops', v_paying,
    -- (audit)
    'mrr_prev', round(v_mrr_prev, 2), 'arr', round(v_mrr * 12, 2),
    'arpu', CASE WHEN v_paying > 0 THEN round(v_mrr / v_paying, 2) ELSE 0 END,
    'unpaid_paid_plan', v_unpaid);
END; $function$;

-- 2. admin_extend_trial: the two-argument version goes; the reason is required.
DROP FUNCTION IF EXISTS public.admin_extend_trial(uuid, integer);
CREATE OR REPLACE FUNCTION public.admin_extend_trial(p_tenant_id uuid, p_days integer, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_t     record;
  v_end   timestamptz;
  v_email text;
BEGIN
  IF NOT app_is_super_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_days IS NULL OR p_days < 1 OR p_days > 90 THEN
    RAISE EXCEPTION 'عدد أيام التمديد من 1 إلى 90' USING ERRCODE = '22023';
  END IF;
  -- (audit) M4: why, recorded with it.
  IF COALESCE(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'سبب التمديد مطلوب' USING ERRCODE = '22023';
  END IF;
  SELECT id, name, subscription_status, trial_ends_at, is_trial INTO v_t FROM public.tenants WHERE id = p_tenant_id FOR UPDATE;
  IF v_t.id IS NULL THEN
    RAISE EXCEPTION 'المحل غير موجود' USING ERRCODE = '02000';
  END IF;
  IF v_t.subscription_status = 'active' AND v_t.is_trial IS NOT TRUE THEN
    RAISE EXCEPTION 'المحل مشترك في باقة مدفوعة؛ لا تجربة لتمديدها' USING ERRCODE = '22023';
  END IF;

  v_end := GREATEST(now(), COALESCE(v_t.trial_ends_at, now())) + make_interval(days => p_days);
  UPDATE public.tenants
     SET trial_ends_at = v_end,
         subscription_status = 'trial',
         is_trial = true,
         locked_at = NULL,
         purge_at = NULL,
         updated_at = now()
   WHERE id = p_tenant_id;

  SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
  INSERT INTO public.saas_security_logs (user_id, user_email, action, details, occurred_at)
  VALUES (auth.uid()::text, v_email, 'extend_trial',
          -- (audit) the reason
          format('tenant %s (%s): +%s days, trial ends %s (was %s), reason: %s', p_tenant_id, v_t.name, p_days, v_end, v_t.trial_ends_at, btrim(p_reason)), now());

  RETURN jsonb_build_object('trial_ends_at', v_end);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_extend_trial(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_extend_trial(uuid, integer, text) TO authenticated, service_role;

-- 3. enforce_staff_plan_limit
CREATE OR REPLACE FUNCTION public.enforce_staff_plan_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_plan_id   text;
  v_max_staff int;
  v_current   int;
BEGIN
  -- Only activating/staying active counts against the limit; deactivating
  -- always proceeds freely.
  IF NEW.status IS DISTINCT FROM 'active' THEN
    RETURN NEW;
  END IF;

  SELECT plan_id INTO v_plan_id FROM public.tenants WHERE id = NEW.tenant_id;
  IF v_plan_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT max_staff INTO v_max_staff FROM public.plans WHERE id = v_plan_id;
  -- (audit) Q2: 0 (or less) is "no limit", as for max_orders.
  IF v_max_staff IS NULL OR v_max_staff <= 0 THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO v_current
    FROM public.staff
   WHERE tenant_id = NEW.tenant_id
     AND status = 'active'
     AND id IS DISTINCT FROM NEW.id;

  IF v_current >= v_max_staff THEN
    -- Kept short (<100 chars) on purpose: getFriendlyErrorMessage
    -- (src/lib/firebase.ts) passes a Postgres error message straight
    -- through to the toast only below that length, else it falls back
    -- to a fully generic message.
    RAISE EXCEPTION 'تجاوزت باقتك الحد الأقصى لعدد الموظفين النشطين (%)', v_max_staff
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. prevent_tax_invoice_tamper
CREATE OR REPLACE FUNCTION public.prevent_tax_invoice_tamper()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_acting_uid    text;
  v_acting_email  citext;
  v_is_test       boolean;  -- (audit)
BEGIN
  -- (audit) The system's own paths first, as before for everyone: a definer
  -- function (the payment sync, the permanent deletion after its tax archive)
  -- runs as its owner.
  IF current_user IN ('postgres', 'service_role') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF app_is_super_admin() THEN
    -- (audit) Q6: an issued tax invoice is corrected by a credit note; the
    -- super admin's own change is allowed for a test shop only.
    SELECT is_test INTO v_is_test FROM public.tenants WHERE id = COALESCE(NEW.tenant_id, OLD.tenant_id);
    IF v_is_test IS TRUE THEN
      v_acting_uid := app_current_uid();
      IF v_acting_uid IS NOT NULL THEN
        SELECT email INTO v_acting_email FROM public.users WHERE id = v_acting_uid;
      END IF;
      INSERT INTO public.saas_security_logs (user_id, user_email, action, details)
      VALUES (
        v_acting_uid,
        v_acting_email,
        'tax_invoice_tamper_bypass',
        format(
          '%s على tax_invoices.id=%s (order_id=%s) عبر استثناء super_admin لمحل تجريبي -- خارج القفل العادي لعدم تعديل/حذف الفواتير الضريبية الصادرة',
          TG_OP, COALESCE(NEW.id, OLD.id), OLD.order_id
        )
      );
      RETURN COALESCE(NEW, OLD);
    END IF;
  END IF;

  RAISE EXCEPTION 'الفواتير الضريبية الصادرة سجل ثابت -- لا يمكن تعديلها أو حذفها مباشرة بعد الإصدار'
    USING ERRCODE = '42501';
END;
$function$;

-- 5. billing_admin: approve and reject (only the guard changes, marked), and reading the requests.
CREATE OR REPLACE FUNCTION public.approve_subscription_request(p_request_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_req    record;
  v_period text;
  v_start  timestamptz;
  v_end    timestamptz;
BEGIN
  -- (audit) M11: the billing admin approves and rejects too.
  IF NOT app_is_platform_billing() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req FROM public.subscription_requests WHERE id = p_request_id FOR UPDATE;
  IF v_req IS NULL THEN
    RAISE EXCEPTION 'subscription request not found' USING ERRCODE = '02000';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'already_processed: request is already %', v_req.status USING ERRCODE = '22023';
  END IF;

  UPDATE public.subscription_requests
     SET status = 'approved', updated_at = now()
   WHERE id = p_request_id;

  -- seen-readiness-fixes-task.md P5 (PLATFORM-06): the plan's own period
  -- (was a year for every plan), from the later of today and the current end.
  SELECT COALESCE(billing_period, 'year') INTO v_period FROM public.plans WHERE id = v_req.plan_id;
  SELECT GREATEST(now(), COALESCE(subscription_end_date, now())) INTO v_start FROM public.tenants WHERE id = v_req.tenant_id;
  v_end := v_start + CASE WHEN v_period = 'month' THEN interval '1 month' ELSE interval '1 year' END;

  UPDATE public.tenants
     SET plan_id = v_req.plan_id,
         status = 'active',
         subscription_status = 'active',
         is_trial = false,
         locked_at = NULL,
         purge_at = NULL,
         subscription_end_date = v_end,
         updated_at = now()
   WHERE id = v_req.tenant_id;

  -- P5 (PLATFORM-05, PLATFORM-06, question 7): Seen's own payment, for every
  -- plan, in Seen's own ledger with a receipt number -- not in the shop's
  -- payments (its sales), which the billing page used to show as Seen's.
  INSERT INTO public.saas_subscription_payments (
    tenant_id, request_id, plan_id, plan_name, amount, original_amount, discount_amount,
    payment_method, reference, period_start, period_end)
  VALUES (
    v_req.tenant_id, v_req.id, v_req.plan_id, v_req.plan_name, COALESCE(v_req.amount, 0),
    v_req.original_amount, v_req.discount_amount, v_req.payment_method,
    COALESCE(v_req.reference_no, 'APPROVED-' || to_char(now(), 'YYYYMMDDHH24MISS')), v_start, v_end)
  ON CONFLICT (request_id) DO NOTHING;
  PERFORM public.saas_log_admin_action('approve_subscription_request', format('request %s, tenant %s, plan %s, amount %s, until %s',
    v_req.id, v_req.tenant_id, v_req.plan_id, COALESCE(v_req.amount, 0), v_end));
END;
$function$;

CREATE OR REPLACE FUNCTION public.reject_subscription_request(p_request_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_req public.subscription_requests;
BEGIN
  -- (audit) M11: the billing admin approves and rejects too.
  IF NOT app_is_platform_billing() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req FROM public.subscription_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'subscription request not found' USING ERRCODE = '02000';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'already_processed: request is already %', v_req.status USING ERRCODE = '22023';
  END IF;

  UPDATE public.subscription_requests
     SET status = 'rejected', rejection_reason = p_reason, updated_at = now()
   WHERE id = p_request_id;

  IF v_req.coupon_id IS NOT NULL THEN
    UPDATE public.coupons SET redemption_count = GREATEST(redemption_count - 1, 0), updated_at = now()
     WHERE id = v_req.coupon_id;
  END IF;
  PERFORM public.saas_log_admin_action('reject_subscription_request', format('request %s, tenant %s, reason: %s',
    v_req.id, v_req.tenant_id, COALESCE(p_reason, '')));
END;
$function$;

DROP POLICY IF EXISTS subscription_requests_billing_read ON public.subscription_requests;
CREATE POLICY subscription_requests_billing_read ON public.subscription_requests
  FOR SELECT TO authenticated USING (app_is_platform_billing());

-- 6. Two-factor required for the platform's team seven days from here (Q7).
INSERT INTO public.saas_settings (key, value, updated_at)
VALUES ('mfa_required_from', to_jsonb(now() + interval '7 days'), now())
ON CONFLICT (key) DO NOTHING;
DROP POLICY IF EXISTS saas_settings_platform_team_read ON public.saas_settings;
CREATE POLICY saas_settings_platform_team_read ON public.saas_settings
  FOR SELECT TO authenticated
  USING (key = 'mfa_required_from' AND EXISTS (SELECT 1 FROM public.saas_users su WHERE su.uid = app_current_uid() AND su.is_active));
