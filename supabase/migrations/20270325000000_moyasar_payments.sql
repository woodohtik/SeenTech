-- seen-moyasar-payments-task.md, phases 2, 5 and 6: a shop pays Seen online (Moyasar's hosted page).
--  * billing_payments: the payment links. What was really paid goes to saas_subscription_payments (Seen's
--    ledger, with its receipt number), by the new column billing_payment_id: one ledger row per link.
--  * apply_billing_payment: the one place a payment becomes a year. Service role only, after the server asked
--    Moyasar itself. It locks the link, so the same event six times is one year and one receipt.
--  * app_cron_call (from its snapshot): one more path, the daily renewal links.
-- approve_subscription_request and admin_activate_plan are not touched. The referral reward is the ledger's
-- own trigger (trg_confirm_referral_on_payment): nothing here counts it.
-- Rollback: supabase/rollbacks/20270325_moyasar_payments.down.sql

CREATE TABLE IF NOT EXISTS public.billing_payments (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  purpose            text        NOT NULL CHECK (purpose IN ('subscription_annual', 'lifetime_license', 'support_annual', 'salem_credit')),
  plan_code          text,
  credit_pack_code   text,
  amount_halalas     integer     NOT NULL CHECK (amount_halalas >= 100),
  currency           text        NOT NULL DEFAULT 'SAR' CHECK (currency = 'SAR'),
  moyasar_invoice_id text        UNIQUE,
  moyasar_payment_id text        UNIQUE,
  status             text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'cancelled', 'refunded')),
  mode               text        NOT NULL CHECK (mode IN ('test', 'live')),
  source             text        NOT NULL DEFAULT 'checkout' CHECK (source IN ('checkout', 'renewal', 'admin')),
  invoice_url        text,
  expires_at         timestamptz NOT NULL,
  method             text,
  note               text,
  created_by_user_id uuid,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  paid_at            timestamptz,
  applied_at         timestamptz,
  raw_last_event     jsonb
);
COMMENT ON TABLE public.billing_payments IS 'Payment links to Seen (Moyasar). Paid ones are in saas_subscription_payments too (seen-moyasar-payments-task.md).';
COMMENT ON COLUMN public.billing_payments.status IS 'failed is an attempt, not the end: the same link can still be paid.';
COMMENT ON COLUMN public.billing_payments.note IS 'Why a paid link was not applied, or what the platform must look at.';
CREATE INDEX IF NOT EXISTS idx_billing_payments_tenant ON public.billing_payments (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_billing_payments_created ON public.billing_payments (created_at DESC);
-- One open link for the same thing: a double press gives the same link back.
CREATE UNIQUE INDEX IF NOT EXISTS uq_billing_payments_open
  ON public.billing_payments (tenant_id, purpose, COALESCE(plan_code, ''), COALESCE(credit_pack_code, ''), mode)
  WHERE status IN ('pending', 'failed');

ALTER TABLE public.billing_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS billing_payments_read ON public.billing_payments;
-- The owner of a locked shop too: app_current_tenant_id() is null for them.
CREATE POLICY billing_payments_read ON public.billing_payments FOR SELECT TO authenticated
  USING (app_is_super_admin() OR app_is_platform_billing()
      OR (tenant_id = app_current_tenant_id() AND app_has_permission('settings.billing'::text))
      OR (app_current_tenant_id() IS NULL AND app_is_tenant_owner(tenant_id)));
REVOKE ALL ON public.billing_payments FROM anon, authenticated;
GRANT SELECT ON public.billing_payments TO authenticated;
GRANT ALL ON public.billing_payments TO service_role;

ALTER TABLE public.saas_subscription_payments
  ADD COLUMN IF NOT EXISTS billing_payment_id uuid UNIQUE REFERENCES public.billing_payments(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.saas_subscription_payments.billing_payment_id IS 'The online payment behind this receipt; null for a transfer or a manual activation.';

CREATE OR REPLACE FUNCTION public.apply_billing_payment(p_id uuid, p_moyasar_payment_id text, p_amount_halalas integer, p_currency text, p_method text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pay     public.billing_payments;
  v_tenant  public.tenants;
  v_plan    record;
  v_start   timestamptz;
  v_end     timestamptz;
  v_receipt text;
  v_reason  text;
BEGIN
  IF COALESCE(btrim(p_moyasar_payment_id), '') = '' THEN
    RAISE EXCEPTION 'moyasar_payment_id is required' USING ERRCODE = '22023';
  END IF;
  -- Moyasar repeats an event up to six times, and the result page asks too: one at a time.
  SELECT * INTO v_pay FROM public.billing_payments WHERE id = p_id FOR UPDATE;
  IF v_pay.id IS NULL THEN
    RAISE EXCEPTION 'billing payment not found' USING ERRCODE = '02000';
  END IF;
  IF v_pay.applied_at IS NOT NULL THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'already_applied');
  END IF;
  IF v_pay.status = 'refunded' THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'refunded');
  END IF;
  IF p_amount_halalas IS DISTINCT FROM v_pay.amount_halalas OR upper(COALESCE(p_currency, '')) <> v_pay.currency THEN
    UPDATE public.billing_payments SET note = 'amount_mismatch', updated_at = now() WHERE id = p_id;
    RETURN jsonb_build_object('applied', false, 'reason', 'amount_mismatch');
  END IF;
  IF EXISTS (SELECT 1 FROM public.billing_payments WHERE moyasar_payment_id = p_moyasar_payment_id AND id <> p_id) THEN
    UPDATE public.billing_payments SET note = 'payment_already_used', updated_at = now() WHERE id = p_id;
    RETURN jsonb_build_object('applied', false, 'reason', 'payment_already_used');
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_pay.tenant_id FOR UPDATE;
  SELECT id, name, price INTO v_plan FROM public.plans WHERE id = v_pay.plan_code;
  -- The money arrived but there is no year to give: kept as paid, with the reason, for the platform to settle.
  -- license_type is read through jsonb because the lifetime licence is not merged yet.
  v_reason := CASE
    WHEN v_pay.purpose <> 'subscription_annual' THEN 'purpose_not_supported'
    WHEN to_jsonb(v_tenant) ->> 'license_type' = 'lifetime' THEN 'lifetime_shop'
    WHEN v_plan.id IS NULL THEN 'plan_missing'
  END;
  IF v_reason IS NOT NULL THEN
    UPDATE public.billing_payments
       SET status = 'paid', paid_at = COALESCE(paid_at, now()), moyasar_payment_id = p_moyasar_payment_id,
           method = p_method, note = v_reason, updated_at = now()
     WHERE id = p_id;
    RETURN jsonb_build_object('applied', false, 'reason', v_reason);
  END IF;

  -- As approve_subscription_request: a year from the later of today and the current end, and the lock is lifted.
  -- One difference: a shop the platform switched off stays off.
  v_start := GREATEST(now(), COALESCE(v_tenant.subscription_end_date, now()));
  v_end := v_start + interval '1 year';
  UPDATE public.tenants
     SET plan_id = v_pay.plan_code,
         status = CASE WHEN status = 'inactive' THEN status ELSE 'active' END,
         subscription_status = 'active',
         is_trial = false,
         locked_at = NULL,
         purge_at = NULL,
         subscription_end_date = v_end,
         updated_at = now()
   WHERE id = v_pay.tenant_id;

  INSERT INTO public.saas_subscription_payments (
    tenant_id, billing_payment_id, plan_id, plan_name, amount, original_amount, discount_amount,
    payment_method, reference, period_start, period_end)
  VALUES (
    v_pay.tenant_id, v_pay.id, v_plan.id, v_plan.name, v_pay.amount_halalas / 100.0, v_pay.amount_halalas / 100.0, 0,
    'online', p_moyasar_payment_id, v_start, v_end)
  RETURNING receipt_number INTO v_receipt;

  UPDATE public.billing_payments
     SET status = 'paid', paid_at = COALESCE(paid_at, now()), applied_at = now(), moyasar_payment_id = p_moyasar_payment_id,
         method = p_method, note = NULL, updated_at = now()
   WHERE id = p_id;
  RETURN jsonb_build_object('applied', true, 'receipt_number', v_receipt, 'period_start', v_start, 'period_end', v_end);
END;
$function$;
REVOKE ALL ON FUNCTION public.apply_billing_payment(uuid, text, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_billing_payment(uuid, text, integer, text, text) TO service_role;

-- From supabase/schema/functions/app_cron_call.sql; the only change is the third path.
CREATE OR REPLACE FUNCTION public.app_cron_call(p_path text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_secret text;
  v_base text;
BEGIN
  IF p_path IS NULL OR p_path NOT IN ('/api/cron/blog-rebuild-sweep', '/api/cron/zatca-queue', '/api/cron/billing-renewals') THEN
    RAISE EXCEPTION 'app_cron_call: path not allowed' USING ERRCODE = '22023';
  END IF;
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'app_cron_secret' LIMIT 1;
  SELECT decrypted_secret INTO v_base FROM vault.decrypted_secrets WHERE name = 'app_base_url' LIMIT 1;
  IF coalesce(v_secret, '') = '' OR coalesce(v_base, '') = '' THEN
    RAISE NOTICE 'app_cron_call: % not called, app_cron_secret or app_base_url is not in the vault', p_path;
    RETURN NULL;
  END IF;
  v_base := rtrim(btrim(v_base), '/');
  -- The secret goes to https://host only: not http, not a path or a query someone added by mistake.
  IF v_base !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?$' THEN
    RAISE NOTICE 'app_cron_call: % not called, app_base_url is not https://host', p_path;
    RETURN NULL;
  END IF;
  RETURN net.http_post(
    url := v_base || p_path,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    timeout_milliseconds := 30000
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.app_cron_call(text) FROM PUBLIC, anon, authenticated, service_role;

-- 08:10 in Riyadh. Without Moyasar's keys the route answers 200 and does nothing.
DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('seen_billing_renewals', '10 5 * * *', $cron$SELECT public.app_cron_call('/api/cron/billing-renewals');$cron$);
  END IF;
END $outer$;
