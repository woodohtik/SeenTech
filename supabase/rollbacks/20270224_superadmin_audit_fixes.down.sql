-- Rollback of 20270224000000_superadmin_audit_fixes.sql (seen-superadmin-audit-2026-12-10-task.md).
-- The six functions as they were (their snapshots before the migration), the two-argument
-- admin_extend_trial back, the billing admin's read of the requests and the 2FA date gone.
-- Payments, trials and logs written meanwhile stay as they are.

BEGIN;

DROP POLICY IF EXISTS saas_settings_platform_team_read ON public.saas_settings;
DELETE FROM public.saas_settings WHERE key = 'mfa_required_from';
DROP POLICY IF EXISTS subscription_requests_billing_read ON public.subscription_requests;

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
  SELECT COALESCE(SUM(CASE WHEN COALESCE(p.billing_period, 'year') = 'month' THEN p.price ELSE p.price / 12.0 END), 0), count(*)
    INTO v_mrr, v_paying
    FROM tenants t JOIN plans p ON p.id = t.plan_id
   WHERE t.subscription_status = 'active' AND NOT COALESCE(t.is_trial, false) AND NOT COALESCE(t.is_test, false)
     AND t.trashed_at IS NULL AND COALESCE(p.price, 0) > 0
     AND (t.subscription_end_date IS NULL OR t.subscription_end_date > now());
  RETURN jsonb_build_object('total_revenue', v_total_revenue, 'monthly', v_monthly, 'mrr', round(v_mrr, 2), 'paying_shops', v_paying);
END; $function$;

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
  IF v_max_staff IS NULL THEN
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

CREATE OR REPLACE FUNCTION public.prevent_tax_invoice_tamper()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_acting_uid    text;
  v_acting_email  citext;
BEGIN
  IF app_is_super_admin() THEN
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
        '%s على tax_invoices.id=%s (order_id=%s) عبر استثناء super_admin -- خارج القفل العادي لعدم تعديل/حذف الفواتير الضريبية الصادرة',
        TG_OP, COALESCE(NEW.id, OLD.id), OLD.order_id
      )
    );
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF current_user IN ('postgres', 'service_role') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  RAISE EXCEPTION 'الفواتير الضريبية الصادرة سجل ثابت -- لا يمكن تعديلها أو حذفها مباشرة بعد الإصدار'
    USING ERRCODE = '42501';
END;
$function$;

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
  IF NOT app_is_super_admin() THEN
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
  IF NOT app_is_super_admin() THEN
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

DROP FUNCTION IF EXISTS public.admin_extend_trial(uuid, integer, text);
CREATE OR REPLACE FUNCTION public.admin_extend_trial(p_tenant_id uuid, p_days integer)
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
          format('tenant %s (%s): +%s days, trial ends %s (was %s)', p_tenant_id, v_t.name, p_days, v_end, v_t.trial_ends_at), now());

  RETURN jsonb_build_object('trial_ends_at', v_end);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_extend_trial(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_extend_trial(uuid, integer) TO authenticated;

DROP FUNCTION IF EXISTS public.app_is_platform_billing();

COMMIT;
