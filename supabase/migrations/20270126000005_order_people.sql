-- seen-open-verticals-task.md, wave 3 (item 4): an order's people (optional)
-- -- name, size, the name embroidered on the piece, department -- imported
-- from Excel, a label each, and ticked off at delivery.
--
--   * public.order_people: the shop's own; read with orders.view, written
--     with orders.create / orders.edit (the order must be the shop's), and
--     ticked with orders.update_status too.
--
-- Test: supabase/tests/order_people_test.sql
-- Rollback: supabase/rollbacks/20270126_order_people.down.sql

CREATE TABLE IF NOT EXISTS public.order_people (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id         uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  name             text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  size             text CHECK (size IS NULL OR length(size) <= 20),
  embroidered_name text CHECK (embroidered_name IS NULL OR length(embroidered_name) <= 60),
  department       text CHECK (department IS NULL OR length(department) <= 80),
  delivered        boolean NOT NULL DEFAULT false,
  delivered_at     timestamptz,
  sort             integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS order_people_order_idx ON public.order_people (order_id, sort);

ALTER TABLE public.order_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_people FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS order_people_read ON public.order_people;
CREATE POLICY order_people_read ON public.order_people FOR SELECT
  USING (app_is_super_admin() OR (tenant_id = app_current_tenant_id() AND app_has_permission('orders.view')));
DROP POLICY IF EXISTS order_people_insert ON public.order_people;
CREATE POLICY order_people_insert ON public.order_people FOR INSERT
  WITH CHECK (tenant_id = app_current_tenant_id() AND (app_has_permission('orders.create') OR app_has_permission('orders.edit'))
              AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.tenant_id = order_people.tenant_id));
DROP POLICY IF EXISTS order_people_update ON public.order_people;
CREATE POLICY order_people_update ON public.order_people FOR UPDATE
  USING (tenant_id = app_current_tenant_id() AND (app_has_permission('orders.edit') OR app_has_permission('orders.create') OR app_has_permission('orders.update_status')))
  WITH CHECK (tenant_id = app_current_tenant_id());
DROP POLICY IF EXISTS order_people_delete ON public.order_people;
CREATE POLICY order_people_delete ON public.order_people FOR DELETE
  USING (tenant_id = app_current_tenant_id() AND (app_has_permission('orders.edit') OR app_has_permission('orders.create')));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_people TO authenticated;
