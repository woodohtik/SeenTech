-- Rollback of 20270203000000_hide_advanced_measurements.sql
-- Puts back `hidden` as it was on every row the migration turned off, then
-- drops the backup. (The app of the release before shows these behind its
-- «مقاسات متقدمة» button again.)
UPDATE public.tenant_measurement_fields f
   SET hidden = b.hidden, updated_at = now()
  FROM public.tenant_measurement_fields_hidden_backup b
 WHERE b.field_id = f.id;
DROP TABLE IF EXISTS public.tenant_measurement_fields_hidden_backup;
