-- seen-open-verticals-task.md, wave 1 (women's tailoring item 2): the fabric
-- a garment takes, set by the shop («عباية» = 3.5 m). The order form fills it
-- in per piece (x the pieces) and the staff member can change it on the order.
-- The thobe keeps its formula from the measurements.
--
-- Test: supabase/tests/garment_fabric_defaults_test.sql
-- Rollback: supabase/rollbacks/20270124_garment_fabric_defaults.down.sql

CREATE TABLE IF NOT EXISTS public.garment_fabric_defaults (
  tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  garment_type text NOT NULL CHECK (length(btrim(garment_type)) BETWEEN 1 AND 80),
  meters       numeric NOT NULL CHECK (meters > 0 AND meters <= 100),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, garment_type)
);

ALTER TABLE public.garment_fabric_defaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.garment_fabric_defaults FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS garment_fabric_defaults_read ON public.garment_fabric_defaults;
CREATE POLICY garment_fabric_defaults_read ON public.garment_fabric_defaults FOR SELECT
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
-- Setting the figures is editing the shop's stock setup (as garment_components).
DROP POLICY IF EXISTS garment_fabric_defaults_insert ON public.garment_fabric_defaults;
CREATE POLICY garment_fabric_defaults_insert ON public.garment_fabric_defaults FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.edit'));
DROP POLICY IF EXISTS garment_fabric_defaults_update ON public.garment_fabric_defaults;
CREATE POLICY garment_fabric_defaults_update ON public.garment_fabric_defaults FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.edit'))
  WITH CHECK (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.edit'));
DROP POLICY IF EXISTS garment_fabric_defaults_delete ON public.garment_fabric_defaults;
CREATE POLICY garment_fabric_defaults_delete ON public.garment_fabric_defaults FOR DELETE
  USING (tenant_id = app_current_tenant_id() AND app_has_permission('inventory.edit'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.garment_fabric_defaults TO authenticated;
