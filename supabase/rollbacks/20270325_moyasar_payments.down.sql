-- Rollback of 20270325000000_moyasar_payments.sql (seen-moyasar-payments-task.md).
-- The receipts in saas_subscription_payments and the years they gave stay. This deletes the payment links
-- (billing_payments): export the table first if any link was paid.
DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'seen_billing_renewals') THEN
    PERFORM cron.unschedule('seen_billing_renewals');
  END IF;
END $outer$;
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
  IF p_path IS NULL OR p_path NOT IN ('/api/cron/blog-rebuild-sweep', '/api/cron/zatca-queue') THEN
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
DROP FUNCTION IF EXISTS public.apply_billing_payment(uuid, text, integer, text, text);
ALTER TABLE public.saas_subscription_payments DROP COLUMN IF EXISTS billing_payment_id;
DROP TABLE IF EXISTS public.billing_payments;
