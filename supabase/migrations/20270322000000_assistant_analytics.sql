-- seen-assistant-admin-task.md, phase 2 (the tabs): what the assistant centre reads, in one call, for the server
-- only (the super admin's routes check the role). Numbers only, like phase 1.
--  * assistant_analytics(from, to, shop): the day's totals of the period (one line per day, shop, kind, channel,
--    provider and model, with the shop's name), the messages from the day's counter, the time to the first word
--    and to the end (median and 95%, from the lines), the ratings, the tools, the drafts, every shop with its
--    switch, own limit and consent, the prices, our cost of each month by provider (next to the bills), the
--    last 30 days (for the calculator), the month so far (for the forecast), and the settings it needs.
--  * assistant_provider_bills: the provider's bill for a month, as the founder types it, to compare with ours.
--  * assistant_settings.usd_to_sar: the exchange rate, 3.75 to begin with (founder question 2).
--  * a shop's own daily limit is set from the platform's edit of a shop (admin_update_tenant_profile, from its
--    snapshot), by the super admin only, and logged with its old and new value like the other fields.

ALTER TABLE public.assistant_settings
  ADD COLUMN IF NOT EXISTS usd_to_sar numeric(8,4) NOT NULL DEFAULT 3.75 CHECK (usd_to_sar > 0 AND usd_to_sar < 100);

CREATE TABLE IF NOT EXISTS public.assistant_provider_bills (
  month       date NOT NULL CHECK (month = date_trunc('month', month)::date),
  provider    text NOT NULL,
  amount_usd  numeric(12,2) NOT NULL CHECK (amount_usd >= 0),
  entered_by  text,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (month, provider)
);
ALTER TABLE public.assistant_provider_bills ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_provider_bills FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.assistant_analytics(p_from date, p_to date, p_tenant uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Riyadh')::date;
  v_month date := date_trunc('month', (now() AT TIME ZONE 'Asia/Riyadh'))::date;
  v_from  timestamptz;
  v_to    timestamptz;
  v_set   assistant_settings;
BEGIN
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 400 THEN
    RAISE EXCEPTION 'bad period' USING ERRCODE = '22023';
  END IF;
  -- The period's days are Riyadh days, like the day's totals.
  v_from := p_from::timestamp AT TIME ZONE 'Asia/Riyadh';
  v_to   := (p_to + 1)::timestamp AT TIME ZONE 'Asia/Riyadh';
  SELECT * INTO v_set FROM assistant_settings WHERE id = 'global';

  RETURN jsonb_build_object(
    'today', v_today,
    'measured_from', (SELECT min(day) FROM assistant_usage_rollup),
    'rows', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'day', r.day, 'tenant_id', r.tenant_id, 'tenant_name', t.name, 'kind', r.kind, 'channel', r.channel,
               'provider', r.provider, 'model', r.model, 'calls', r.calls, 'failed_calls', r.failed_calls,
               'unpriced_calls', r.unpriced_calls, 'input_tokens', r.input_tokens, 'cached_tokens', r.cached_tokens,
               'audio_tokens', r.audio_tokens, 'output_tokens', r.output_tokens, 'reasoning_tokens', r.reasoning_tokens,
               'audio_seconds', r.audio_seconds, 'cost_usd', r.cost_usd)
             ORDER BY r.day, t.name, r.kind, r.model)
        FROM assistant_usage_rollup r LEFT JOIN tenants t ON t.id = r.tenant_id
       WHERE r.day BETWEEN p_from AND p_to AND (p_tenant IS NULL OR r.tenant_id = p_tenant)), '[]'::jsonb),
    'messages', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('day', d.usage_date, 'tenant_id', d.tenant_id, 'count', d.message_count) ORDER BY d.usage_date)
        FROM assistant_usage_daily d
       WHERE d.usage_date BETWEEN p_from AND p_to AND (p_tenant IS NULL OR d.tenant_id = p_tenant::text)), '[]'::jsonb),
    'latency', (
      SELECT jsonb_build_object('n', count(*),
               'first_p50', percentile_cont(0.5) WITHIN GROUP (ORDER BY e.first_ms),
               'first_p95', percentile_cont(0.95) WITHIN GROUP (ORDER BY e.first_ms),
               'total_p50', percentile_cont(0.5) WITHIN GROUP (ORDER BY e.total_ms),
               'total_p95', percentile_cont(0.95) WITHIN GROUP (ORDER BY e.total_ms))
        FROM assistant_usage_events e
       WHERE e.kind = 'chat' AND e.status = 'ok' AND e.created_at >= v_from AND e.created_at < v_to
         AND (p_tenant IS NULL OR e.tenant_id = p_tenant)),
    'feedback', (
      SELECT jsonb_build_object('up', count(*) FILTER (WHERE f.rating = 1), 'down', count(*) FILTER (WHERE f.rating = -1))
        FROM assistant_feedback f
       WHERE f.updated_at >= v_from AND f.updated_at < v_to AND (p_tenant IS NULL OR f.tenant_id = p_tenant)),
    'tools', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', x.tool_name, 'calls', x.calls, 'denied', x.denied) ORDER BY x.calls DESC, x.tool_name)
        FROM (SELECT c.tool_name, count(*) FILTER (WHERE NOT c.denied) AS calls, count(*) FILTER (WHERE c.denied) AS denied
                FROM assistant_tool_calls c
               WHERE c.created_at >= v_from AND c.created_at < v_to AND (p_tenant IS NULL OR c.tenant_id = p_tenant)
                 AND c.tool_name NOT IN ('saveInventoryItem', 'saveInventoryImport')
               GROUP BY c.tool_name) x), '[]'::jsonb),
    -- The cards save in the browser and report saved or cancelled (routes/assistantCardOutcome.ts).
    'drafts', (
      SELECT jsonb_build_object(
               'offered', count(*) FILTER (WHERE c.tool_name IN ('draftInventoryItem', 'draftInventoryImport') AND NOT c.denied),
               'saved', count(*) FILTER (WHERE c.tool_name IN ('saveInventoryItem', 'saveInventoryImport') AND c.params ->> 'status' = 'saved'),
               'cancelled', count(*) FILTER (WHERE c.tool_name IN ('saveInventoryItem', 'saveInventoryImport') AND c.params ->> 'status' = 'cancelled'))
        FROM assistant_tool_calls c
       WHERE c.created_at >= v_from AND c.created_at < v_to AND (p_tenant IS NULL OR c.tenant_id = p_tenant)),
    'shops', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'is_test', COALESCE(t.is_test, false),
               'assistant_enabled', t.assistant_enabled IS DISTINCT FROM false, 'daily_limit', t.assistant_daily_limit,
               'opted_in', COALESCE(o.enabled AND o.provider = v_set.active_provider, false)) ORDER BY t.name)
        FROM tenants t
        LEFT JOIN LATERAL (SELECT e.enabled, e.provider FROM assistant_opt_in_events e
                            WHERE e.tenant_id = t.id ORDER BY e.id DESC LIMIT 1) o ON true), '[]'::jsonb),
    'prices', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', p.id, 'provider', p.provider, 'model', p.model, 'effective_from', p.effective_from,
               'input_usd', p.input_usd, 'cached_usd', p.cached_usd, 'audio_usd', p.audio_usd, 'output_usd', p.output_usd,
               'source', p.source, 'used', EXISTS (SELECT 1 FROM assistant_usage_events u WHERE u.price_id = p.id))
             ORDER BY p.provider, p.model, p.effective_from)
        FROM assistant_model_prices p), '[]'::jsonb),
    -- Our cost of each of the last 13 months by provider, every shop and the tests, next to the bills typed.
    'monthly', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('month', m.month, 'provider', m.provider, 'cost_usd', m.cost_usd,
               'unpriced_calls', m.unpriced_calls, 'bill_usd', b.amount_usd) ORDER BY m.month DESC, m.provider)
        FROM (SELECT date_trunc('month', r.day)::date AS month, r.provider, sum(r.cost_usd) AS cost_usd, sum(r.unpriced_calls) AS unpriced_calls
                FROM assistant_usage_rollup r WHERE r.day >= (v_month - interval '12 months')
               GROUP BY 1, 2) m
        LEFT JOIN assistant_provider_bills b ON b.month = m.month AND b.provider = m.provider), '[]'::jsonb),
    -- The last 30 whole days, every shop: the calculator's averages.
    'last30', (
      SELECT jsonb_build_object('messages', (SELECT COALESCE(sum(d.message_count), 0) FROM assistant_usage_daily d
                                              WHERE d.usage_date >= v_today - 30 AND d.usage_date < v_today),
               'chat_cost_usd', COALESCE(sum(r.cost_usd) FILTER (WHERE r.kind = 'chat'), 0),
               'voice_cost_usd', COALESCE(sum(r.cost_usd) FILTER (WHERE r.kind = 'transcribe'), 0),
               'voice_calls', COALESCE(sum(r.calls) FILTER (WHERE r.kind = 'transcribe'), 0),
               'audio_seconds', COALESCE(sum(r.audio_seconds) FILTER (WHERE r.kind = 'transcribe'), 0))
        FROM assistant_usage_rollup r WHERE r.day >= v_today - 30 AND r.day < v_today),
    -- The month so far (whole days, then today), for the forecast; the shop chosen, or every shop.
    'month', (
      SELECT jsonb_build_object('start', v_month,
               'days', extract(day FROM (v_month + interval '1 month' - interval '1 day'))::int,
               'completed_days', v_today - v_month,
               'cost_completed_usd', COALESCE(sum(r.cost_usd) FILTER (WHERE r.day < v_today), 0),
               'cost_today_usd', COALESCE(sum(r.cost_usd) FILTER (WHERE r.day = v_today), 0),
               'unpriced_calls', COALESCE(sum(r.unpriced_calls), 0))
        FROM assistant_usage_rollup r WHERE r.day >= v_month AND r.day <= v_today AND (p_tenant IS NULL OR r.tenant_id = p_tenant)),
    'settings', jsonb_build_object('usd_to_sar', COALESCE(v_set.usd_to_sar, 3.75), 'daily_message_limit', v_set.daily_message_limit,
               'active_provider', v_set.active_provider, 'active_model', v_set.active_model)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.assistant_analytics(date, date, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_analytics(date, date, uuid) TO service_role;

-- ── A shop's own daily limit, from the platform's edit of a shop (both from their snapshot).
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
                                  'assistant_enabled', 'is_test', 'is_showcase',
                                  'assistant_daily_limit']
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
  -- seen-assistant-admin-task.md, phase 2: a shop's own daily limit, empty = the platform's (founder question 9).
  IF p_patch ? 'assistant_daily_limit' AND NOT (jsonb_typeof(p_patch -> 'assistant_daily_limit') = 'null'
     OR (jsonb_typeof(p_patch -> 'assistant_daily_limit') = 'number' AND (p_patch ->> 'assistant_daily_limit') ~ '^[0-9]{1,6}$')) THEN
    RAISE EXCEPTION 'الحد اليومي رقم صحيح من 0 وفوق، أو فاضي للحد العام' USING ERRCODE = '22023';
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
    assistant_daily_limit = CASE WHEN p_patch ? 'assistant_daily_limit' THEN (p_patch ->> 'assistant_daily_limit')::integer ELSE assistant_daily_limit END,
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
