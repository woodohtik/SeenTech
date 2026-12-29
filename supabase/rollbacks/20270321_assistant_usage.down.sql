-- Rollback of 20270321000000_assistant_usage.sql (seen-assistant-admin-task.md, phase 1).
-- Puts assistant_begin_turn back as it was (counted only with a daily limit, no shop limit) and removes the
-- measuring tables. The recorded numbers go with them.

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('seen_assistant_usage_cleanup');
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $outer$;

CREATE OR REPLACE FUNCTION public.assistant_begin_turn(p_tenant_id text, p_provider text, p_daily_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_enabled  boolean;
  v_vertical text;
  v_last     record;
  v_opted    boolean := false;
  v_count    integer;
BEGIN
  IF p_tenant_id IS NULL OR p_tenant_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN jsonb_build_object('found', false, 'assistant_enabled', NULL, 'vertical', NULL, 'opted_in', false, 'message_count', NULL);
  END IF;

  SELECT t.assistant_enabled, t.vertical INTO v_enabled, v_vertical
    FROM tenants t WHERE t.id = p_tenant_id::uuid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false, 'assistant_enabled', NULL, 'vertical', NULL, 'opted_in', false, 'message_count', NULL);
  END IF;

  IF v_enabled IS DISTINCT FROM false THEN
    SELECT e.enabled, e.provider INTO v_last
      FROM assistant_opt_in_events e
     WHERE e.tenant_id = p_tenant_id::uuid
     ORDER BY e.id DESC
     LIMIT 1;
    v_opted := FOUND AND v_last.enabled IS TRUE
               AND COALESCE(btrim(p_provider), '') <> '' AND v_last.provider = p_provider;
  END IF;

  IF v_opted AND COALESCE(p_daily_limit, 0) > 0 THEN
    INSERT INTO assistant_usage_daily (tenant_id, usage_date, message_count)
    VALUES (p_tenant_id, current_date, 1)
    ON CONFLICT (tenant_id, usage_date)
    DO UPDATE SET message_count = assistant_usage_daily.message_count + 1
    RETURNING message_count INTO v_count;
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'assistant_enabled', v_enabled,
    'vertical', v_vertical,
    'opted_in', v_opted,
    'message_count', v_count
  );
END;
$function$;

ALTER TABLE public.tenants DROP COLUMN IF EXISTS assistant_daily_limit;
DROP FUNCTION IF EXISTS public.cleanup_assistant_usage();
DROP FUNCTION IF EXISTS public.record_assistant_usage(jsonb);
DROP TABLE IF EXISTS public.assistant_usage_rollup;
DROP TABLE IF EXISTS public.assistant_usage_events;
DROP TABLE IF EXISTS public.assistant_model_prices;
DROP FUNCTION IF EXISTS public.assistant_model_prices_frozen();
