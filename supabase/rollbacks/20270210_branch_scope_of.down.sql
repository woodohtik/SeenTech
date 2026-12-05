-- Rollback of 20270210000002_branch_scope_of.sql: the lock function asks the
-- staff table itself again, then the shared rule goes.

CREATE OR REPLACE FUNCTION public.app_current_branch_scope()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT s.branch_id
    FROM public.staff s
   WHERE s.id = public.app_current_staff_id()
     AND s.role = 'branch_manager'
     AND s.branch_id IS NOT NULL
     AND (SELECT count(*) FROM public.branches b WHERE b.tenant_id = s.tenant_id) >= 2;
$function$;

DROP FUNCTION IF EXISTS public.app_branch_scope_of(uuid);
