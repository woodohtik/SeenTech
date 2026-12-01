-- seen-measurement-templates-task.md, phase 1: the shop's measurement template.
--
--   * public.tenant_measurement_fields: what a shop changed in its
--     measurement list, one row per field it touched -- the built-in ones
--     (order, column, basic or advanced, required, hidden, shown to the
--     customer), the library's and its own (by name, at most 20). No row
--     at all = the list of today, exactly (src/constants/measurementTemplate.ts
--     resolves it). A field of its own that the shop deletes is archived,
--     never removed: its stored values keep their name.
--   * public.tenant_measurement_settings: the default view of the three
--     (data, figure, data and drawing), the ones shown, and the second
--     language of the printed sheet.
--   * save_public_measurements: the customer's link sends only the
--     measurements it shows; the shop's others in measurements.custom stay
--     (like the tailor's notes already did). Redefined from
--     supabase/schema/functions/save_public_measurements.sql; nothing removed.
--
-- Values: the built-in keys stay where they are; the library's and the
-- shop's own go in measurements.custom by key. No stored data changes.
--
-- Test: supabase/tests/measurement_templates_test.sql
-- Rollback: supabase/rollbacks/20270130_measurement_templates.down.sql

CREATE TABLE IF NOT EXISTS public.tenant_measurement_fields (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  set_key          text NOT NULL CHECK (set_key IN ('thobe', 'womens')),
  field_key        text NOT NULL CHECK (field_key ~ '^[A-Za-z][A-Za-z0-9_]{1,31}$'),
  kind             text NOT NULL CHECK (kind IN ('builtin', 'library', 'custom')),
  label_ar         text CHECK (label_ar IS NULL OR char_length(btrim(label_ar)) BETWEEN 1 AND 40),
  label_en         text CHECK (label_en IS NULL OR char_length(label_en) <= 40),
  label_ur         text CHECK (label_ur IS NULL OR char_length(label_ur) <= 40),
  sort             integer NOT NULL DEFAULT 0,
  tier             text NOT NULL DEFAULT 'basic' CHECK (tier IN ('basic', 'advanced')),
  column_side      text NOT NULL DEFAULT 'end' CHECK (column_side IN ('start', 'end')),
  required         boolean NOT NULL DEFAULT false,
  hidden           boolean NOT NULL DEFAULT false,
  customer_visible boolean NOT NULL DEFAULT false,
  archived         boolean NOT NULL DEFAULT false,
  zone             text CHECK (zone IS NULL OR zone ~ '^[a-zA-Z]{1,20}$'),
  max_cm           numeric NOT NULL DEFAULT 200 CHECK (max_cm > 0 AND max_cm <= 300),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, set_key, field_key),
  -- A shop's own: its Arabic name, and a key of its own shape (c_ and 3-16 letters or digits).
  CONSTRAINT tenant_measurement_fields_custom_shape CHECK (
    kind <> 'custom' OR (label_ar IS NOT NULL AND field_key ~ '^c_[a-z0-9]{3,16}$')
  )
);
CREATE INDEX IF NOT EXISTS tenant_measurement_fields_tenant ON public.tenant_measurement_fields (tenant_id, set_key);

-- At most 20 of the shop's own (not archived), per measurement set.
CREATE OR REPLACE FUNCTION public.tenant_measurement_fields_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.kind = 'custom' AND NOT NEW.archived AND (
    SELECT count(*) FROM public.tenant_measurement_fields f
     WHERE f.tenant_id = NEW.tenant_id AND f.set_key = NEW.set_key AND f.kind = 'custom'
       AND NOT f.archived AND f.id <> NEW.id
  ) >= 20 THEN
    RAISE EXCEPTION 'حد المقاسات الخاصة بالمحل 20 مقاساً' USING ERRCODE = 'P0001';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_tenant_measurement_fields_limit ON public.tenant_measurement_fields;
CREATE TRIGGER trg_tenant_measurement_fields_limit
  BEFORE INSERT OR UPDATE ON public.tenant_measurement_fields
  FOR EACH ROW EXECUTE FUNCTION public.tenant_measurement_fields_limit();

ALTER TABLE public.tenant_measurement_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_measurement_fields FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_measurement_fields_read ON public.tenant_measurement_fields;
CREATE POLICY tenant_measurement_fields_read ON public.tenant_measurement_fields FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS tenant_measurement_fields_insert ON public.tenant_measurement_fields;
CREATE POLICY tenant_measurement_fields_insert ON public.tenant_measurement_fields FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS tenant_measurement_fields_update ON public.tenant_measurement_fields;
CREATE POLICY tenant_measurement_fields_update ON public.tenant_measurement_fields FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'))
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS tenant_measurement_fields_delete ON public.tenant_measurement_fields;
CREATE POLICY tenant_measurement_fields_delete ON public.tenant_measurement_fields FOR DELETE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_measurement_fields TO authenticated;

CREATE TABLE IF NOT EXISTS public.tenant_measurement_settings (
  tenant_id      uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  default_view   text NOT NULL DEFAULT 'data_drawing' CHECK (default_view IN ('data', 'figure', 'data_drawing')),
  enabled_views  text[] NOT NULL DEFAULT ARRAY['data', 'figure', 'data_drawing']
                 CHECK (cardinality(enabled_views) >= 1 AND enabled_views <@ ARRAY['data', 'figure', 'data_drawing']::text[]),
  sheet_language text NOT NULL DEFAULT 'en' CHECK (sheet_language IN ('en', 'ur')),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenant_measurement_settings_default_shown CHECK (default_view = ANY (enabled_views))
);
ALTER TABLE public.tenant_measurement_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_measurement_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_measurement_settings_read ON public.tenant_measurement_settings;
CREATE POLICY tenant_measurement_settings_read ON public.tenant_measurement_settings FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS tenant_measurement_settings_insert ON public.tenant_measurement_settings;
CREATE POLICY tenant_measurement_settings_insert ON public.tenant_measurement_settings FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS tenant_measurement_settings_update ON public.tenant_measurement_settings;
CREATE POLICY tenant_measurement_settings_update ON public.tenant_measurement_settings FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'))
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
GRANT SELECT, INSERT, UPDATE ON public.tenant_measurement_settings TO authenticated;

-- save_public_measurements, from supabase/schema/functions/save_public_measurements.sql:
-- the same, plus `custom` merged -- what the link sends replaces those keys
-- only, the shop's other measurements stay.
CREATE OR REPLACE FUNCTION public.save_public_measurements(p_token uuid, p_measurements jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_c   record;
  v_new jsonb;
BEGIN
  SELECT id, tenant_id, name, measurements, measurements_token_expires_at INTO v_c
    FROM public.customers WHERE measurements_token = public.measurements_token_digest(p_token) FOR UPDATE;
  IF NOT FOUND OR v_c.measurements_token_expires_at IS NULL OR v_c.measurements_token_expires_at <= now() THEN
    RETURN NULL;
  END IF;
  -- The customer's link never writes the tailor's notes, and never erases
  -- them: whatever notes are stored stay, any sent are dropped.
  v_new := COALESCE(p_measurements, '{}'::jsonb) - 'fieldNotes';
  IF jsonb_typeof(v_c.measurements -> 'fieldNotes') = 'object' THEN
    v_new := v_new || jsonb_build_object('fieldNotes', v_c.measurements -> 'fieldNotes');
  END IF;
  -- seen-measurement-templates-task.md: the link shows only the shop's
  -- measurements marked for the customer; the others stored in `custom` stay.
  IF jsonb_typeof(v_c.measurements -> 'custom') = 'object' THEN
    v_new := v_new || jsonb_build_object('custom',
      (v_c.measurements -> 'custom')
      || CASE WHEN jsonb_typeof(v_new -> 'custom') = 'object' THEN v_new -> 'custom' ELSE '{}'::jsonb END);
  END IF;
  INSERT INTO public.customer_measurement_changes (tenant_id, customer_id, previous, new)
  VALUES (v_c.tenant_id, v_c.id, v_c.measurements, v_new);
  UPDATE public.customers SET measurements = v_new WHERE id = v_c.id;
  INSERT INTO public.notifications (tenant_id, title, message, type, status, metadata)
  VALUES (v_c.tenant_id, 'تحديث مقاسات',
          'سجّل العميل ' || COALESCE(v_c.name, '') || ' مقاساته عبر الرابط.',
          'order', 'unread', jsonb_build_object('customer_id', v_c.id, 'kind', 'measurements_from_link'));
  RETURN jsonb_build_object('customer_id', v_c.id);
END;
$function$;
