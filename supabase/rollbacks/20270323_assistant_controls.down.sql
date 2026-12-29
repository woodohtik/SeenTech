-- Rollback of 20270323000000_assistant_controls.sql (seen-assistant-admin-task.md, phase 3).
-- The switches, the voice settings, the budget and the change log go; the two reads with them. The tools come
-- back for every shop (the server treats a missing switch as on), and nothing stops Salem for a budget.
DROP FUNCTION IF EXISTS public.assistant_reconsent_count(text);
DROP FUNCTION IF EXISTS public.assistant_month_cost();
DROP TABLE IF EXISTS public.assistant_settings_changes;
ALTER TABLE public.assistant_settings
  DROP COLUMN IF EXISTS tool_add_item,
  DROP COLUMN IF EXISTS tool_excel_import,
  DROP COLUMN IF EXISTS voice_enabled,
  DROP COLUMN IF EXISTS voice_max_seconds,
  DROP COLUMN IF EXISTS voice_model,
  DROP COLUMN IF EXISTS monthly_budget_sar,
  DROP COLUMN IF EXISTS budget_action;
