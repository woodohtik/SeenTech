-- seen-assistant-admin-task.md, phase 1 (measuring): every call to an AI provider leaves one line of numbers --
-- tokens, time, the result, the cost at the price of that day -- and adds to the day's total (Riyadh days) in the
-- same step. Numbers only: no question, reply, voice or key. Read and written by the server alone (service_role),
-- like the other assistant tables.
-- assistant_begin_turn is redefined from supabase/schema/functions/assistant_begin_turn.sql: the message is counted
-- with no daily limit too, and a shop's own limit (tenants.assistant_daily_limit) comes before the platform's.
-- Rollback: supabase/rollbacks/20270321_assistant_usage.down.sql

-- ── Prices: dollars per million tokens, by the day they start. A price in use is never changed: a new line is added.
CREATE TABLE IF NOT EXISTS public.assistant_model_prices (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider       text NOT NULL,
  model          text NOT NULL,
  effective_from date NOT NULL,
  input_usd      numeric(12,6) NOT NULL CHECK (input_usd >= 0),
  cached_usd     numeric(12,6) CHECK (cached_usd >= 0),
  audio_usd      numeric(12,6) CHECK (audio_usd >= 0),
  output_usd     numeric(12,6) NOT NULL CHECK (output_usd >= 0),
  source         text,
  added_by       uuid,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, model, effective_from)
);
ALTER TABLE public.assistant_model_prices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_model_prices FROM anon, authenticated;

-- ── One line per call. The id comes from the server, so writing it again does not add a second line.
CREATE TABLE IF NOT EXISTS public.assistant_usage_events (
  id               uuid PRIMARY KEY,
  created_at       timestamptz NOT NULL DEFAULT now(),
  tenant_id        uuid REFERENCES public.tenants(id) ON DELETE SET NULL,  -- a deleted shop's cost stays
  user_id          uuid,
  kind             text NOT NULL CHECK (kind IN ('chat', 'transcribe', 'admin_test', 'connection_test')),
  channel          text NOT NULL DEFAULT 'app' CHECK (channel IN ('app', 'whatsapp')),
  provider         text NOT NULL,
  model            text NOT NULL,
  input_tokens     integer CHECK (input_tokens >= 0),      -- without the cache
  cached_tokens    integer CHECK (cached_tokens >= 0),
  audio_tokens     integer CHECK (audio_tokens >= 0),
  output_tokens    integer CHECK (output_tokens >= 0),     -- with the thinking
  reasoning_tokens integer CHECK (reasoning_tokens >= 0),  -- shown only, already in output_tokens
  audio_seconds    numeric(8,2) CHECK (audio_seconds >= 0),
  steps            integer CHECK (steps >= 0),
  first_ms         integer CHECK (first_ms >= 0),
  total_ms         integer CHECK (total_ms >= 0),
  status           text NOT NULL CHECK (status IN ('ok', 'empty', 'failed', 'stopped')),
  cost_usd         numeric(14,8),                          -- null: no price for this model that day
  price_id         uuid REFERENCES public.assistant_model_prices(id)
);
CREATE INDEX IF NOT EXISTS assistant_usage_events_created_idx ON public.assistant_usage_events (created_at);
CREATE INDEX IF NOT EXISTS assistant_usage_events_tenant_idx ON public.assistant_usage_events (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS assistant_usage_events_price_idx ON public.assistant_usage_events (price_id);
ALTER TABLE public.assistant_usage_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_usage_events FROM anon, authenticated;

-- ── The day's totals, kept for ever (the lines go after 13 months). No link to the shop: it outlives it.
CREATE TABLE IF NOT EXISTS public.assistant_usage_rollup (
  day              date NOT NULL,
  tenant_id        uuid,
  kind             text NOT NULL,
  channel          text NOT NULL,
  provider         text NOT NULL,
  model            text NOT NULL,
  calls            integer NOT NULL DEFAULT 0,
  failed_calls     integer NOT NULL DEFAULT 0,
  unpriced_calls   integer NOT NULL DEFAULT 0,
  input_tokens     bigint NOT NULL DEFAULT 0,
  cached_tokens    bigint NOT NULL DEFAULT 0,
  audio_tokens     bigint NOT NULL DEFAULT 0,
  output_tokens    bigint NOT NULL DEFAULT 0,
  reasoning_tokens bigint NOT NULL DEFAULT 0,
  audio_seconds    numeric(12,2) NOT NULL DEFAULT 0,
  cost_usd         numeric(16,8) NOT NULL DEFAULT 0,       -- of the priced calls
  UNIQUE NULLS NOT DISTINCT (day, tenant_id, kind, channel, provider, model)
);
CREATE INDEX IF NOT EXISTS assistant_usage_rollup_day_idx ON public.assistant_usage_rollup (day);
ALTER TABLE public.assistant_usage_rollup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_usage_rollup FROM anon, authenticated;

-- ── A price already used by a line is never changed or deleted.
CREATE OR REPLACE FUNCTION public.assistant_model_prices_frozen()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM assistant_usage_events WHERE price_id = OLD.id) THEN
    RAISE EXCEPTION 'هذا السعر انحسبت عليه رسائل، أضف سعر جديد بتاريخ بدايته بدل ما تعدّله';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$function$;
DROP TRIGGER IF EXISTS assistant_model_prices_frozen ON public.assistant_model_prices;
CREATE TRIGGER assistant_model_prices_frozen BEFORE UPDATE OR DELETE ON public.assistant_model_prices
  FOR EACH ROW EXECUTE FUNCTION public.assistant_model_prices_frozen();

-- ── One call: its line, its cost at the price of its Riyadh day, and the day's total -- one step.
CREATE OR REPLACE FUNCTION public.record_assistant_usage(p_event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_at     timestamptz := COALESCE((p_event->>'created_at')::timestamptz, now());
  v_day    date := (v_at AT TIME ZONE 'Asia/Riyadh')::date;
  v_price  assistant_model_prices;
  v_cost   numeric(14,8);
  v_ev     assistant_usage_events;
BEGIN
  SELECT * INTO v_price FROM assistant_model_prices
   WHERE provider = p_event->>'provider' AND model = p_event->>'model' AND effective_from <= v_day
   ORDER BY effective_from DESC LIMIT 1;
  IF FOUND THEN
    v_cost := (COALESCE((p_event->>'input_tokens')::numeric, 0) * v_price.input_usd
             + COALESCE((p_event->>'cached_tokens')::numeric, 0) * COALESCE(v_price.cached_usd, v_price.input_usd)
             + COALESCE((p_event->>'audio_tokens')::numeric, 0) * COALESCE(v_price.audio_usd, v_price.input_usd)
             + COALESCE((p_event->>'output_tokens')::numeric, 0) * v_price.output_usd) / 1000000;
  END IF;

  INSERT INTO assistant_usage_events (id, created_at, tenant_id, user_id, kind, channel, provider, model,
    input_tokens, cached_tokens, audio_tokens, output_tokens, reasoning_tokens, audio_seconds, steps, first_ms, total_ms,
    status, cost_usd, price_id)
  VALUES ((p_event->>'id')::uuid, v_at, (p_event->>'tenant_id')::uuid, (p_event->>'user_id')::uuid,
    p_event->>'kind', COALESCE(p_event->>'channel', 'app'), p_event->>'provider', p_event->>'model',
    (p_event->>'input_tokens')::int, (p_event->>'cached_tokens')::int, (p_event->>'audio_tokens')::int,
    (p_event->>'output_tokens')::int, (p_event->>'reasoning_tokens')::int, (p_event->>'audio_seconds')::numeric,
    (p_event->>'steps')::int, (p_event->>'first_ms')::int, (p_event->>'total_ms')::int,
    p_event->>'status', v_cost, v_price.id)
  ON CONFLICT (id) DO NOTHING
  RETURNING * INTO v_ev;
  IF v_ev.id IS NULL THEN
    RETURN jsonb_build_object('recorded', false);  -- written before: counted once
  END IF;

  INSERT INTO assistant_usage_rollup AS r (day, tenant_id, kind, channel, provider, model, calls, failed_calls, unpriced_calls,
    input_tokens, cached_tokens, audio_tokens, output_tokens, reasoning_tokens, audio_seconds, cost_usd)
  VALUES (v_day, v_ev.tenant_id, v_ev.kind, v_ev.channel, v_ev.provider, v_ev.model, 1,
    (v_ev.status = 'failed')::int, (v_ev.cost_usd IS NULL)::int,
    COALESCE(v_ev.input_tokens, 0), COALESCE(v_ev.cached_tokens, 0), COALESCE(v_ev.audio_tokens, 0),
    COALESCE(v_ev.output_tokens, 0), COALESCE(v_ev.reasoning_tokens, 0), COALESCE(v_ev.audio_seconds, 0), COALESCE(v_ev.cost_usd, 0))
  ON CONFLICT (day, tenant_id, kind, channel, provider, model) DO UPDATE SET
    calls = r.calls + 1,
    failed_calls = r.failed_calls + EXCLUDED.failed_calls,
    unpriced_calls = r.unpriced_calls + EXCLUDED.unpriced_calls,
    input_tokens = r.input_tokens + EXCLUDED.input_tokens,
    cached_tokens = r.cached_tokens + EXCLUDED.cached_tokens,
    audio_tokens = r.audio_tokens + EXCLUDED.audio_tokens,
    output_tokens = r.output_tokens + EXCLUDED.output_tokens,
    reasoning_tokens = r.reasoning_tokens + EXCLUDED.reasoning_tokens,
    audio_seconds = r.audio_seconds + EXCLUDED.audio_seconds,
    cost_usd = r.cost_usd + EXCLUDED.cost_usd;

  RETURN jsonb_build_object('recorded', true, 'cost_usd', v_ev.cost_usd);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.record_assistant_usage(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_assistant_usage(jsonb) TO service_role;

-- ── The lines stay 13 months (founder question 10); the day's totals stay.
CREATE OR REPLACE FUNCTION public.cleanup_assistant_usage()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DELETE FROM public.assistant_usage_events WHERE created_at < now() - interval '13 months';
$function$;
REVOKE EXECUTE ON FUNCTION public.cleanup_assistant_usage() FROM PUBLIC, anon, authenticated;

DO $outer$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('seen_assistant_usage_cleanup', '43 3 * * *', $cron$SELECT public.cleanup_assistant_usage();$cron$);
  END IF;
END $outer$;

-- ── The prices, checked on ai.google.dev/pricing on 29 December 2026 (paid standard tier). The other models are
-- added by the founder from the page when he turns them on.
INSERT INTO public.assistant_model_prices (provider, model, effective_from, input_usd, cached_usd, audio_usd, output_usd, source) VALUES
  ('gemini', 'gemini-3.5-flash-lite', '2026-07-20', 0.30, 0.03, 0.30, 2.50, 'https://ai.google.dev/gemini-api/docs/pricing (29 Dec 2026)'),
  ('gemini', 'gemini-3.6-flash', '2026-01-01', 0.75, 0.075, NULL, 3.75, 'https://ai.google.dev/gemini-api/docs/pricing (29 Dec 2026), price until 31 Dec 2026'),
  ('gemini', 'gemini-3.6-flash', '2027-01-01', 1.50, 0.15, NULL, 7.50, 'https://ai.google.dev/gemini-api/docs/pricing (29 Dec 2026), from 1 Jan 2027')
ON CONFLICT (provider, model, effective_from) DO NOTHING;

-- ── A shop's own daily limit (founder question 9): empty = the platform's. Its owner cannot set it:
-- tenants_no_self_billing_escalation lets an owner change only its allow-list, and this column is not on it.
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS assistant_daily_limit integer CHECK (assistant_daily_limit >= 0);

-- assistant_begin_turn(p_tenant_id text, p_provider text, p_daily_limit integer)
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
  v_limit    integer;
BEGIN
  -- Not a shop id at all (the platform's own account): not found, never an error.
  IF p_tenant_id IS NULL OR p_tenant_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN jsonb_build_object('found', false, 'assistant_enabled', NULL, 'vertical', NULL, 'opted_in', false, 'message_count', NULL);
  END IF;

  SELECT t.assistant_enabled, t.vertical, t.assistant_daily_limit INTO v_enabled, v_vertical, v_limit
    FROM tenants t WHERE t.id = p_tenant_id::uuid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false, 'assistant_enabled', NULL, 'vertical', NULL, 'opted_in', false, 'message_count', NULL);
  END IF;
  -- seen-assistant-admin-task.md, phase 1 item 9: the shop's own limit first, then the platform's.
  v_limit := COALESCE(v_limit, p_daily_limit, 0);

  IF v_enabled IS DISTINCT FROM false THEN
    SELECT e.enabled, e.provider INTO v_last
      FROM assistant_opt_in_events e
     WHERE e.tenant_id = p_tenant_id::uuid
     ORDER BY e.id DESC
     LIMIT 1;
    v_opted := FOUND AND v_last.enabled IS TRUE
               AND COALESCE(btrim(p_provider), '') <> '' AND v_last.provider = p_provider;
  END IF;

  -- Counted with no limit too (phase 1 item 9); the limit stops a turn only when above 0 (the server checks).
  IF v_opted THEN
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
    'message_count', v_count,
    'daily_limit', v_limit
  );
END;
$function$;
