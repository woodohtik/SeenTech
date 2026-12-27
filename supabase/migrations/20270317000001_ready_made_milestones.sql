-- =============================================================================
-- seen-ready-made-vertical-task.md, question 5: a ready-made shop's «مبروك» is its first product (then its first
-- sale, already a milestone), instead of its first fabric. A new milestone key, first_product: reached once the
-- shop has a product that is not a service. Both functions from supabase/schema/functions/; only the new key
-- is added (to claim_milestone's list and app_milestone_reached's CASE).
-- Rollback: supabase/rollbacks/20270317_ready_made_milestones.down.sql.
-- =============================================================================

-- app_milestone_reached(p_tenant uuid, p_key text)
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
    WHEN 'first_product'  THEN EXISTS (SELECT 1 FROM public.inventory_items i
                                        WHERE i.tenant_id = p_tenant AND COALESCE(i.is_service, false) = false)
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

-- claim_milestone(p_key text)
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
      'first_delivery', 'first_employee', 'first_sale', 'setup_done', 'orders_10', 'orders_100', 'first_product') THEN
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
