-- seen-assistant-speed-task.md, phase 2 item 2: the start of an assistant
-- turn in one call instead of three in a row from the server (the shop's
-- switch and activity, the owner's consent, the day's message count).
--
-- Same rules, same order as the route had them:
--   1. the shop's assistant switched off -> nothing counted;
--   2. the owner has not turned it on for the active provider (the last
--      consent line decides, and it must name this provider) -> nothing counted;
--   3. otherwise the day's count goes up by one, on the same row
--      increment_assistant_usage() writes, unless there is no daily limit.
-- The route still decides what to answer (403 / 429) from what comes back.
--
-- New function; nothing existing is changed. Only the server calls it.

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
  -- Not a shop id at all (the platform's own account): not found, never an error.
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

REVOKE ALL ON FUNCTION public.assistant_begin_turn(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_begin_turn(text, text, integer) TO service_role;
