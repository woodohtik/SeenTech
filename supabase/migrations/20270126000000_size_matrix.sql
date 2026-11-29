-- seen-open-verticals-task.md, wave 3 (item 3): the size matrix.
--
--   * public.size_settings: the shop's size system -- letters (XS..3XL),
--     numbers (36..56) or its own list -- and the metres a piece of each
--     size takes (the matrix's default, changed on the line). Read by the
--     shop's staff, set with settings.edit.
--   * The specialty line's «الكمية» and «نطاق المقاسات» fields go: the
--     matrix (attributes.size_matrix) sets the line's quantity and sizes.
--     The vertical is not open yet (coming soon), so no shop's orders use them.
--
-- Test: supabase/tests/size_settings_test.sql
-- Rollback: supabase/rollbacks/20270126_size_matrix.down.sql

CREATE TABLE IF NOT EXISTS public.size_settings (
  tenant_id       uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  system          text NOT NULL DEFAULT 'letters' CHECK (system IN ('letters', 'numbers', 'custom')),
  custom_sizes    text[] NOT NULL DEFAULT '{}' CHECK (cardinality(custom_sizes) <= 40),
  meters_per_size jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(meters_per_size) = 'object'),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.size_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.size_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS size_settings_read ON public.size_settings;
CREATE POLICY size_settings_read ON public.size_settings FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS size_settings_insert ON public.size_settings;
CREATE POLICY size_settings_insert ON public.size_settings FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
DROP POLICY IF EXISTS size_settings_update ON public.size_settings;
CREATE POLICY size_settings_update ON public.size_settings FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'))
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('settings.edit'));
GRANT SELECT, INSERT, UPDATE ON public.size_settings TO authenticated;

DELETE FROM public.vertical_field_schemas
 WHERE vertical_key = 'specialty_clothing' AND applies_to = 'order_item' AND field_key IN ('quantity', 'size_range');
