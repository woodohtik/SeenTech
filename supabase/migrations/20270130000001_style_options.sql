-- seen-measurement-templates-task.md, phase 5: tailoring options as data.
--
--   * closure_type gains 'snaps' («طقطق»): create_tailoring_order and
--     update_tailoring_order cast the line's closure to this enum, so the
--     new option saves with no change to them.
--   * public.tenant_style_options: what a shop changed in the options of
--     src/constants/styleOptions.ts -- a built-in one hidden or reordered,
--     or its own (c_ key, Arabic name, an optional picture under the shop's
--     own folder in the uploads bucket). Not on the three enum groups, whose
--     columns take the system's values only. At most 20 of its own per group.
--     Read by the shop's staff, changed with settings.edit.
-- No stored order or customer value changes: today's options keep their ids.
--
-- Test: supabase/tests/style_options_test.sql
-- Rollback: supabase/rollbacks/20270130_style_options.down.sql

ALTER TYPE public.closure_type ADD VALUE IF NOT EXISTS 'snaps';

CREATE TABLE IF NOT EXISTS public.tenant_style_options (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  group_key  text NOT NULL CHECK (group_key IN (
               'collarType', 'collarTip', 'collarPadding', 'pocketShape', 'pocketType', 'cuffStyle', 'cuffType',
               'jabzorShape', 'closureType', 'closureVisibility', 'chestStyle', 'shoulderStyle', 'cuttingType')),
  option_key text NOT NULL CHECK (option_key ~ '^[a-z][a-z0-9_]{1,23}$'),
  kind       text NOT NULL CHECK (kind IN ('builtin', 'custom')),
  label_ar   text CHECK (label_ar IS NULL OR char_length(btrim(label_ar)) BETWEEN 1 AND 40),
  label_en   text CHECK (label_en IS NULL OR char_length(label_en) <= 40),
  label_ur   text CHECK (label_ur IS NULL OR char_length(label_ur) <= 40),
  image_url  text CHECK (image_url IS NULL OR (char_length(image_url) <= 500 AND image_url ~ '^https://')),
  sort       integer NOT NULL DEFAULT 0,
  hidden     boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, group_key, option_key),
  CONSTRAINT tenant_style_options_custom_shape CHECK (
    kind <> 'custom' OR (
      label_ar IS NOT NULL AND option_key ~ '^c_[a-z0-9]{3,16}$'
      AND group_key NOT IN ('collarPadding', 'closureType', 'closureVisibility')
    )
  )
);

CREATE OR REPLACE FUNCTION public.tenant_style_options_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.kind = 'custom' AND (
    SELECT count(*) FROM public.tenant_style_options o
     WHERE o.tenant_id = NEW.tenant_id AND o.group_key = NEW.group_key AND o.kind = 'custom' AND o.id <> NEW.id
  ) >= 20 THEN
    RAISE EXCEPTION 'حد خيارات المحل 20 خياراً لكل مجموعة' USING ERRCODE = 'P0001';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_tenant_style_options_limit ON public.tenant_style_options;
CREATE TRIGGER trg_tenant_style_options_limit
  BEFORE INSERT OR UPDATE ON public.tenant_style_options
  FOR EACH ROW EXECUTE FUNCTION public.tenant_style_options_limit();

ALTER TABLE public.tenant_style_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_style_options FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_style_options_read ON public.tenant_style_options;
CREATE POLICY tenant_style_options_read ON public.tenant_style_options FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS tenant_style_options_insert ON public.tenant_style_options;
CREATE POLICY tenant_style_options_insert ON public.tenant_style_options FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS tenant_style_options_update ON public.tenant_style_options;
CREATE POLICY tenant_style_options_update ON public.tenant_style_options FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'))
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS tenant_style_options_delete ON public.tenant_style_options;
CREATE POLICY tenant_style_options_delete ON public.tenant_style_options FOR DELETE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_style_options TO authenticated;
