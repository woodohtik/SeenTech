-- Undo 20270315000000_clothing_direction.sql (seen-clothing-direction-task.md).
--   * womens_tailoring back to coming_soon: no new shop signs up on it. Shops that signed up keep working
--     (the readiness gate runs only when a shop's vertical changes).
--   * The column's old default. The platform row keeps its text: the super admin changes it from the
--     settings page.
UPDATE public.verticals SET readiness = 'coming_soon' WHERE key = 'womens_tailoring';
ALTER TABLE public.assistant_settings
  ALTER COLUMN system_prompt SET DEFAULT 'سين برنامج لإدارة محلات التفصيل (رجالي ونسائي وستائر وتنجيد). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.';
DELETE FROM supabase_migrations.schema_migrations WHERE version = '20270315000000';
