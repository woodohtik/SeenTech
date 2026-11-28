-- seen-open-verticals-task.md, wave 2 (item 3): the curtain calculator's hem
-- defaults, set by the shop (top, bottom, each side, in cm); the calculator
-- uses 15 / 20 / 5 when the shop has set none. Read by the shop's staff (the
-- order form needs them), set with settings.edit.
--
-- Test: supabase/tests/curtain_settings_test.sql
-- Rollback: supabase/rollbacks/20270125_curtain_settings.down.sql

CREATE TABLE IF NOT EXISTS public.curtain_settings (
  tenant_id     uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  top_hem_cm    numeric NOT NULL DEFAULT 15 CHECK (top_hem_cm >= 0 AND top_hem_cm <= 100),
  bottom_hem_cm numeric NOT NULL DEFAULT 20 CHECK (bottom_hem_cm >= 0 AND bottom_hem_cm <= 100),
  side_hem_cm   numeric NOT NULL DEFAULT 5 CHECK (side_hem_cm >= 0 AND side_hem_cm <= 50),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.curtain_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curtain_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS curtain_settings_read ON public.curtain_settings;
CREATE POLICY curtain_settings_read ON public.curtain_settings FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS curtain_settings_insert ON public.curtain_settings;
CREATE POLICY curtain_settings_insert ON public.curtain_settings FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS curtain_settings_update ON public.curtain_settings;
CREATE POLICY curtain_settings_update ON public.curtain_settings FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'))
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
GRANT SELECT, INSERT, UPDATE ON public.curtain_settings TO authenticated;
