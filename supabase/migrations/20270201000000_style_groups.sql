-- seen-splash-pickers-style-groups-google-signup-task.md, phase 4: a shop
-- hides (and shows again) a whole tailoring group -- «نوع الرقبة» and all its
-- options -- not only one option of it (tenant_style_options).
--
-- No row for a group: shown (as before this table). Read by the shop's
-- members (the order form, the customer form); written with the settings
-- permission; the same policies as tenant_style_options.
-- Rollback: supabase/rollbacks/20270201_style_groups.down.sql

CREATE TABLE IF NOT EXISTS public.tenant_style_groups (
  tenant_id  uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  group_key  text NOT NULL CHECK (group_key IN (
               'collarType', 'collarTip', 'collarPadding', 'pocketShape', 'pocketType', 'cuffStyle', 'cuffType',
               'jabzorShape', 'closureType', 'closureVisibility', 'chestStyle', 'shoulderStyle', 'cuttingType')),
  hidden     boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, group_key)
);

DROP TRIGGER IF EXISTS trg_tenant_style_groups_updated_at ON public.tenant_style_groups;
CREATE TRIGGER trg_tenant_style_groups_updated_at
  BEFORE UPDATE ON public.tenant_style_groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tenant_style_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_style_groups FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_style_groups_read ON public.tenant_style_groups;
CREATE POLICY tenant_style_groups_read ON public.tenant_style_groups FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS tenant_style_groups_insert ON public.tenant_style_groups;
CREATE POLICY tenant_style_groups_insert ON public.tenant_style_groups FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS tenant_style_groups_update ON public.tenant_style_groups;
CREATE POLICY tenant_style_groups_update ON public.tenant_style_groups FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'))
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS tenant_style_groups_delete ON public.tenant_style_groups;
CREATE POLICY tenant_style_groups_delete ON public.tenant_style_groups FOR DELETE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_style_groups TO authenticated;
