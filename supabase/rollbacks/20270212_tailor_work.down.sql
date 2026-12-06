-- Rollback of 20270212000000_tailor_work.sql: the alterations, their functions,
-- «يقص», and the guard as it was (supabase/schema/functions snapshot before).
DROP FUNCTION IF EXISTS public.finish_order_alteration(uuid);
DROP FUNCTION IF EXISTS public.record_order_alteration(uuid, text);
DROP TABLE IF EXISTS public.order_alterations;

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
  THEN
    RAISE EXCEPTION 'يمكنك فقط تعديل رمز الدخول الخاص بك أو حالة التعريف التمهيدي' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

ALTER TABLE public.staff DROP COLUMN IF EXISTS can_cut;
