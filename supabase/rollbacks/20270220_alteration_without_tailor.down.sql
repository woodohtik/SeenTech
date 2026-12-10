-- Rollback of 20270220000002_alteration_without_tailor.sql: the definition before it
-- (supabase/schema/functions/finish_order_alteration.sql as of 9 Dec 2026).

CREATE OR REPLACE FUNCTION public.finish_order_alteration(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_staff  uuid := public.app_current_staff_id();
  v_alt    record;
BEGIN
  SELECT a.id, a.tailor_id, a.done_at INTO v_alt
    FROM public.order_alterations a WHERE a.id = p_id AND a.tenant_id = v_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'التعديل غير موجود' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (v_alt.tailor_id = v_staff OR (public.app_has_permission('orders.update_status') AND public.app_current_role() <> 'tailor')) THEN
    RAISE EXCEPTION 'يقفله خياط الطلب أو المدير' USING ERRCODE = '42501';
  END IF;
  IF v_alt.done_at IS NOT NULL THEN
    RETURN;
  END IF;
  UPDATE public.order_alterations SET done_at = now(), done_by = v_staff WHERE id = p_id;
END;
$function$;
