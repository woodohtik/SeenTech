-- seen-permissions-audit-2026-12-10-task.md, phase 4: finish_order_alteration
-- let any employee close an alteration that has no tailor (tailor_id NULL),
-- because NOT (NULL OR false) is NULL and the IF does not raise on NULL.
-- Found by the extended permissions matrix; test:
-- supabase/tests/alteration_without_tailor_test.sql.
-- Started from supabase/schema/functions/finish_order_alteration.sql.
-- No line removed: the check is the same, each side wrapped in coalesce.
-- The 'tailor' role exception stays as it was (outside Q1-Q4; reported).
-- Rollback: supabase/rollbacks/20270220_alteration_without_tailor.down.sql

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
  -- An alteration with no tailor: "tailor_id = me" is NULL, so each side is
  -- coalesced -- NULL no longer lets the whole check through.
  IF NOT (coalesce(v_alt.tailor_id = v_staff, false)
          OR (coalesce(public.app_has_permission('orders.update_status'), false)
              AND coalesce(public.app_current_role() <> 'tailor', false))) THEN
    RAISE EXCEPTION 'يقفله خياط الطلب أو المدير' USING ERRCODE = '42501';
  END IF;
  IF v_alt.done_at IS NOT NULL THEN
    RETURN;
  END IF;
  UPDATE public.order_alterations SET done_at = now(), done_by = v_staff WHERE id = p_id;
END;
$function$;
