-- seen-reports-by-role-study.md, phase 4 (ف6, ف7; questions 1 and 5).
--
-- 1. «يقص» (question 1's default: no cutter role): staff.can_cut. Whoever
--    has it gets «للقص» in «شغلي». Set by the owner or admin, as any other
--    employee's column (staff_column_protection_guard); the employee cannot
--    set it on their own row -- the guard's self-edit list gains can_cut
--    (redefined from supabase/schema/functions/staff_column_protection_guard.sql,
--    nothing else changed).
-- 2. «رجع للتعديل» (question 5's default): a delivered order brought back
--    is recorded against its tailor in order_alterations -- the order, its
--    tailor, the reason, who recorded it and when; the tailor marks it done.
--    The order's status and money do not change (update_order_status* are
--    not touched). Written only through record_order_alteration (the
--    counter: orders.update_status, not a tailor) and
--    finish_order_alteration (the order's tailor, or orders.update_status).
--    Read by the shop, a branch manager their branch's (as the order).
--
-- Test: supabase/tests/tailor_work_test.sql
-- Rollback: supabase/rollbacks/20270212_tailor_work.down.sql

ALTER TABLE public.staff ADD COLUMN IF NOT EXISTS can_cut boolean NOT NULL DEFAULT false;
-- staff is read column by column (pin_hash stays hidden); «يقص» is readable.
GRANT SELECT (can_cut) ON public.staff TO authenticated;

CREATE OR REPLACE FUNCTION public.staff_column_protection_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  actor_role TEXT;
  is_self BOOLEAN;
BEGIN
  IF app_is_super_admin() OR current_user IN ('postgres', 'service_role') THEN
    RETURN NEW;
  END IF;

  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'لا يمكن تغيير المستأجر لصف موظف' USING ERRCODE = '42501';
  END IF;

  IF NEW.uid IS DISTINCT FROM OLD.uid THEN
    IF NOT (
      OLD.uid IS NULL
      AND NEW.uid = app_current_uid()
      AND public.staff_self_uid_link_is_valid(app_current_uid(), OLD.email)
    ) THEN
      RAISE EXCEPTION 'لا يمكن تغيير ربط المستخدم (uid) لهذا الموظف' USING ERRCODE = '42501';
    END IF;

    -- Legitimate first-login self-link (AuthContext.tsx:301 sends only
    -- `{ uid }`, nothing else): OLD.uid IS NULL here, so the is_self check
    -- below (which requires OLD.uid IS NOT NULL) would otherwise treat
    -- this as "editing someone else's row" and require the caller to
    -- already be owner/admin -- which an invited cashier linking their own
    -- row for the very first time is not. The check above already proved
    -- this is the caller's own account; accept it outright.
    RETURN NEW;
  END IF;

  actor_role := app_current_role();
  is_self := (OLD.uid IS NOT NULL AND OLD.uid = app_current_uid());

  IF NOT is_self THEN
    IF actor_role IS NULL OR actor_role NOT IN ('owner', 'admin') THEN
      RAISE EXCEPTION 'لا يمكنك تعديل بيانات موظف آخر' USING ERRCODE = '42501';
    END IF;

    IF OLD.role = 'owner' AND actor_role <> 'owner' THEN
      RAISE EXCEPTION 'لا يمكن تعديل صف المالك إلا من المالك نفسه' USING ERRCODE = '42501';
    END IF;

    IF (NEW.commission_type IS DISTINCT FROM OLD.commission_type
        OR NEW.commission_value IS DISTINCT FROM OLD.commission_value
        OR NEW.commission_balance IS DISTINCT FROM OLD.commission_balance)
       AND actor_role NOT IN ('owner', 'admin') THEN
      RAISE EXCEPTION 'تعديل العمولة يتطلب owner أو admin' USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
  END IF;

  -- Self-edit: owner/admin get the same unrestricted access Onboarding.tsx
  -- already relies on (name/branch_id/must_change_pin on first login).
  IF actor_role IN ('owner', 'admin') THEN
    RETURN NEW;
  END IF;

  -- Self-edit by a non-owner/admin: only these operational columns.
  IF NEW.name IS DISTINCT FROM OLD.name
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.phone IS DISTINCT FROM OLD.phone
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.role_id IS DISTINCT FROM OLD.role_id
     OR NEW.branch_id IS DISTINCT FROM OLD.branch_id
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.is_test IS DISTINCT FROM OLD.is_test
     OR NEW.commission_type IS DISTINCT FROM OLD.commission_type
     OR NEW.commission_value IS DISTINCT FROM OLD.commission_value
     OR NEW.commission_balance IS DISTINCT FROM OLD.commission_balance
     OR NEW.can_cut IS DISTINCT FROM OLD.can_cut
  THEN
    RAISE EXCEPTION 'يمكنك فقط تعديل رمز الدخول الخاص بك أو حالة التعريف التمهيدي' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TABLE IF NOT EXISTS public.order_alterations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  tailor_id uuid REFERENCES public.staff(id) ON DELETE SET NULL,
  reason text,
  created_by uuid REFERENCES public.staff(id) ON DELETE SET NULL,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz,
  done_by uuid REFERENCES public.staff(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS order_alterations_order_idx ON public.order_alterations (order_id);
CREATE INDEX IF NOT EXISTS order_alterations_tailor_idx ON public.order_alterations (tenant_id, tailor_id, created_at DESC);

ALTER TABLE public.order_alterations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_alterations FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.order_alterations FROM authenticated;
GRANT SELECT ON public.order_alterations TO authenticated;

CREATE POLICY order_alterations_tenant_read ON public.order_alterations
  FOR SELECT TO authenticated
  USING (app_is_super_admin() OR tenant_id = app_current_tenant_id());
CREATE POLICY order_alterations_branch_scope ON public.order_alterations
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.app_current_branch_scope()) IS NULL
         OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_alterations.order_id));

CREATE OR REPLACE FUNCTION public.record_order_alteration(p_order_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_staff  uuid := public.app_current_staff_id();
  v_scope  uuid := public.app_current_branch_scope();
  v_order  record;
  v_id     uuid;
BEGIN
  IF v_tenant IS NULL OR NOT public.app_has_permission('orders.update_status') OR public.app_current_role() = 'tailor' THEN
    RAISE EXCEPTION 'تسجيل «رجع للتعديل» من الكاشير أو المدير' USING ERRCODE = '42501';
  END IF;
  SELECT id, branch_id, status, assigned_tailor_id INTO v_order
    FROM public.orders WHERE id = p_order_id AND tenant_id = v_tenant
     AND (v_scope IS NULL OR branch_id = v_scope);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'الطلب غير موجود' USING ERRCODE = 'P0002';
  END IF;
  IF v_order.status::text NOT IN ('delivered', 'partial_delivered') THEN
    RAISE EXCEPTION 'الطلب ما انسلّم بعد -- «رجع للتعديل» بعد التسليم' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.order_alterations (tenant_id, order_id, tailor_id, reason, created_by, created_by_name)
  VALUES (v_tenant, p_order_id, v_order.assigned_tailor_id, NULLIF(left(btrim(coalesce(p_reason, '')), 500), ''),
          v_staff, (SELECT name FROM public.staff WHERE id = v_staff))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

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

REVOKE ALL ON FUNCTION public.record_order_alteration(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finish_order_alteration(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_order_alteration(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.finish_order_alteration(uuid) TO authenticated, service_role;
