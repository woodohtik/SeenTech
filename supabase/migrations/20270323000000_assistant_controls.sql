-- seen-assistant-admin-task.md, phase 3 (settings and budget): what the founder turns on and off, and what the
-- assistant may spend. Numbers and switches only, for the server (the super admin's routes check the role).
--  * assistant_settings: adding an item by talking, from an Excel file, voice messages (off until the voice task
--    is ready: seen-salem-voice-messages-task.md), the longest recording (10 to 120 seconds) and the model that
--    turns voice into text (empty = Salem's own), the month's budget in riyals (empty = none, founder question 5)
--    and what reaching it does: «alert» (the default) or «stop».
--  * assistant_settings_changes: each field changed, before and after, who and when. A key is never written:
--    its line says only that it changed. The instructions' text is not copied either, only that they changed.
--  * assistant_month_cost(): this Riyadh month's cost so far, from the day's totals (for the budget).
--  * assistant_reconsent_count(provider): the shops whose owner agreed to another provider -- they are asked
--    again if the provider changes (consent is for one provider).

ALTER TABLE public.assistant_settings
  ADD COLUMN IF NOT EXISTS tool_add_item      boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tool_excel_import  boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS voice_enabled      boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS voice_max_seconds  integer NOT NULL DEFAULT 120,
  ADD COLUMN IF NOT EXISTS voice_model        text,
  ADD COLUMN IF NOT EXISTS monthly_budget_sar numeric(10,2),
  ADD COLUMN IF NOT EXISTS budget_action      text NOT NULL DEFAULT 'alert';

ALTER TABLE public.assistant_settings DROP CONSTRAINT IF EXISTS assistant_settings_voice_max_seconds_check;
ALTER TABLE public.assistant_settings ADD CONSTRAINT assistant_settings_voice_max_seconds_check
  CHECK (voice_max_seconds BETWEEN 10 AND 120);
ALTER TABLE public.assistant_settings DROP CONSTRAINT IF EXISTS assistant_settings_voice_model_check;
ALTER TABLE public.assistant_settings ADD CONSTRAINT assistant_settings_voice_model_check
  CHECK (voice_model IS NULL OR voice_model ~ '^[A-Za-z0-9._:/-]{1,80}$');
ALTER TABLE public.assistant_settings DROP CONSTRAINT IF EXISTS assistant_settings_budget_check;
ALTER TABLE public.assistant_settings ADD CONSTRAINT assistant_settings_budget_check
  CHECK (monthly_budget_sar IS NULL OR (monthly_budget_sar > 0 AND monthly_budget_sar < 10000000));
ALTER TABLE public.assistant_settings DROP CONSTRAINT IF EXISTS assistant_settings_budget_action_check;
ALTER TABLE public.assistant_settings ADD CONSTRAINT assistant_settings_budget_action_check
  CHECK (budget_action IN ('alert', 'stop'));

CREATE TABLE IF NOT EXISTS public.assistant_settings_changes (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  changed_at timestamptz NOT NULL DEFAULT now(),
  changed_by text CHECK (changed_by IS NULL OR length(changed_by) <= 200),
  field      text NOT NULL CHECK (field ~ '^[a-z_]{1,40}(:[a-z0-9_-]{1,40})?$'),
  old_value  text CHECK (old_value IS NULL OR length(old_value) <= 200),
  new_value  text CHECK (new_value IS NULL OR length(new_value) <= 200)
);
CREATE INDEX IF NOT EXISTS assistant_settings_changes_at_idx ON public.assistant_settings_changes (changed_at DESC);
ALTER TABLE public.assistant_settings_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assistant_settings_changes FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.assistant_month_cost()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'month', date_trunc('month', (now() AT TIME ZONE 'Asia/Riyadh'))::date,
    'cost_usd', COALESCE(sum(r.cost_usd), 0),
    'unpriced_calls', COALESCE(sum(r.unpriced_calls), 0))
  FROM assistant_usage_rollup r
  WHERE r.day >= date_trunc('month', (now() AT TIME ZONE 'Asia/Riyadh'))::date;
$$;
REVOKE ALL ON FUNCTION public.assistant_month_cost() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_month_cost() TO service_role;

CREATE OR REPLACE FUNCTION public.assistant_reconsent_count(p_provider text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT count(*)::int
    FROM tenants t
    JOIN LATERAL (SELECT e.enabled, e.provider FROM assistant_opt_in_events e
                   WHERE e.tenant_id = t.id ORDER BY e.id DESC LIMIT 1) o ON true
   WHERE o.enabled IS TRUE
     AND o.provider IS DISTINCT FROM p_provider
     AND t.assistant_enabled IS DISTINCT FROM false;
$$;
REVOKE ALL ON FUNCTION public.assistant_reconsent_count(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assistant_reconsent_count(text) TO service_role;
