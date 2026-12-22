-- seen-first-time-celebrations-task.md, phase 1: «مبروك» the first time, once per shop (not per
-- device, not per person). The app asks claim_milestone(key) right after a save; true means this is
-- the shop's first time and the card shows.
-- Rollback: supabase/rollbacks/20270309_tenant_milestones.down.sql

CREATE TABLE IF NOT EXISTS public.tenant_milestones (
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  key         text NOT NULL,
  achieved_at timestamptz NOT NULL DEFAULT now(),
  achieved_by uuid NULL,
  PRIMARY KEY (tenant_id, key)
);

ALTER TABLE public.tenant_milestones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tenant_milestones FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.tenant_milestones FROM authenticated;
GRANT SELECT ON public.tenant_milestones TO authenticated;

-- The shop's staff read their own shop's rows; writes come from claim_milestone only.
DROP POLICY IF EXISTS tenant_milestones_read ON public.tenant_milestones;
CREATE POLICY tenant_milestones_read ON public.tenant_milestones
  FOR SELECT TO authenticated
  USING (tenant_id = public.app_current_tenant_id() OR public.app_is_super_admin());

-- Has the shop really reached it? The browser is not trusted: every key is checked on the shop's data.
-- Test data counts (the owner learns on it: task question 10).
CREATE OR REPLACE FUNCTION public.app_milestone_reached(p_tenant uuid, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE p_key
    WHEN 'first_customer' THEN EXISTS (SELECT 1 FROM public.customers c WHERE c.tenant_id = p_tenant)
    WHEN 'first_fabric'   THEN EXISTS (SELECT 1 FROM public.inventory_items i
                                        WHERE i.tenant_id = p_tenant AND i.category = 'fabric'
                                          AND COALESCE(i.is_service, false) = false)
    WHEN 'first_order'    THEN EXISTS (SELECT 1 FROM public.orders o WHERE o.tenant_id = p_tenant AND o.kind = 'tailoring')
    WHEN 'orders_10'      THEN (SELECT count(*) FROM (SELECT 1 FROM public.orders o
                                  WHERE o.tenant_id = p_tenant AND o.kind = 'tailoring' LIMIT 10) x) >= 10
    WHEN 'orders_100'     THEN (SELECT count(*) FROM (SELECT 1 FROM public.orders o
                                  WHERE o.tenant_id = p_tenant AND o.kind = 'tailoring' LIMIT 100) x) >= 100
    WHEN 'first_payment'  THEN EXISTS (SELECT 1 FROM public.payments p WHERE p.tenant_id = p_tenant AND p.amount > 0)
    WHEN 'first_delivery' THEN EXISTS (SELECT 1 FROM public.orders o
                                        WHERE o.tenant_id = p_tenant AND o.kind = 'tailoring' AND o.status = 'delivered')
    WHEN 'first_employee' THEN EXISTS (SELECT 1 FROM public.staff s WHERE s.tenant_id = p_tenant AND s.role <> 'owner')
    WHEN 'first_sale'     THEN EXISTS (SELECT 1 FROM public.orders o WHERE o.tenant_id = p_tenant AND o.kind = 'pos_sale')
    WHEN 'setup_done'     THEN EXISTS (SELECT 1 FROM public.tailor_requests r JOIN public.tenants t ON t.owner_uid = r.uid
                                        WHERE t.id = p_tenant AND COALESCE(r.onboarding_step, 1) >= 4)
    ELSE false
  END;
$function$;

REVOKE ALL ON FUNCTION public.app_milestone_reached(uuid, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_milestone(p_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_rows   int;
BEGIN
  IF p_key IS NULL OR p_key NOT IN ('first_customer', 'first_fabric', 'first_order', 'first_payment',
      'first_delivery', 'first_employee', 'first_sale', 'setup_done', 'orders_10', 'orders_100') THEN
    RAISE EXCEPTION 'unknown milestone: %', p_key USING ERRCODE = '22023';
  END IF;
  IF v_tenant IS NULL THEN
    RETURN false;
  END IF;
  IF NOT public.app_milestone_reached(v_tenant, p_key) THEN
    RETURN false;
  END IF;

  INSERT INTO public.tenant_milestones (tenant_id, key, achieved_by)
  VALUES (v_tenant, p_key, public.app_current_staff_id())
  ON CONFLICT (tenant_id, key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows = 1;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_milestone(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_milestone(text) TO authenticated;

-- Shops that exist today: what they did before is not celebrated (task question 4).
INSERT INTO public.tenant_milestones (tenant_id, key, achieved_at, achieved_by)
SELECT t.id, k.key, now(), NULL
  FROM public.tenants t
 CROSS JOIN (VALUES ('first_customer'), ('first_fabric'), ('first_order'), ('first_payment'), ('first_delivery'),
                    ('first_employee'), ('first_sale'), ('setup_done'), ('orders_10'), ('orders_100')) AS k(key)
 WHERE public.app_milestone_reached(t.id, k.key)
ON CONFLICT (tenant_id, key) DO NOTHING;
