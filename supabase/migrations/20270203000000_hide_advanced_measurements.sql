-- seen-measurements-default-view-fields-style-on-order-task.md, phase 3,
-- question 3 (founder, 2 Dec 2026): no «مقاسات متقدمة» section any more -- a
-- measurement is shown or off. The ready-made advanced ones are off in every
-- existing shop; a shop turns on what it needs from the settings.
--
-- * A shop with no rows: nothing here -- the app's new default hides them.
-- * A shop with rows: its rows for the ready-made advanced measurements
--   (kind 'builtin') become hidden. Its own measurements and the library
--   ones it turned on are not touched, whatever their tier: it chose them.
-- * No customer row and no measurement value is changed.
-- * The tier column stays, unused (dropped later, once settled).
-- Each changed row's old `hidden` is kept in a backup table, closed to the
-- app; the rollback puts it back.
-- Rollback: supabase/rollbacks/20270203_hide_advanced_measurements.down.sql

CREATE TABLE IF NOT EXISTS public.tenant_measurement_fields_hidden_backup (
  field_id   uuid PRIMARY KEY,
  hidden     boolean NOT NULL,
  saved_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tenant_measurement_fields_hidden_backup ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_measurement_fields_hidden_backup FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.tenant_measurement_fields_hidden_backup FROM PUBLIC, anon, authenticated;

WITH ready_made_advanced(set_key, field_key) AS (
  VALUES
    ('thobe', 'sleeveCuff'), ('thobe', 'sleeveTopWidth'), ('thobe', 'sleeveHem'), ('thobe', 'cuffWidth'),
    ('thobe', 'waist'), ('thobe', 'bottomHem'), ('thobe', 'neckFold'),
    ('womens', 'underBust'), ('womens', 'backLength'), ('womens', 'backWidth'), ('womens', 'bustPointLength'),
    ('womens', 'sideLength'), ('womens', 'frontWaistLength')
), turned_off AS (
  SELECT f.id, f.hidden
    FROM public.tenant_measurement_fields f
    JOIN ready_made_advanced a ON a.set_key = f.set_key AND a.field_key = f.field_key
   WHERE f.kind = 'builtin' AND NOT f.hidden
), saved AS (
  INSERT INTO public.tenant_measurement_fields_hidden_backup (field_id, hidden)
  SELECT id, hidden FROM turned_off
  ON CONFLICT (field_id) DO NOTHING
  RETURNING field_id
)
UPDATE public.tenant_measurement_fields f
   SET hidden = true, updated_at = now()
  FROM saved
 WHERE f.id = saved.field_id;
