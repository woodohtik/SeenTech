-- seen-reports-by-role-study.md, phase 2 (ف3): one rule for the branch lock,
-- for the database's policies (the signed-in caller) and for the server's
-- assistant (which reads with its own key and knows the employee by id).
-- app_current_branch_scope() (20270210000000) now asks it for the caller.
--   Locked: a branch manager with a branch, in a shop with two branches or more.
-- Closed to the browser: it answers for any employee id.
-- Rollback: supabase/rollbacks/20270210_branch_scope_of.down.sql

CREATE OR REPLACE FUNCTION public.app_branch_scope_of(p_staff_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT s.branch_id
    FROM public.staff s
   WHERE s.id = p_staff_id
     AND s.role = 'branch_manager'
     AND s.branch_id IS NOT NULL
     AND (SELECT count(*) FROM public.branches b WHERE b.tenant_id = s.tenant_id) >= 2;
$function$;

REVOKE ALL ON FUNCTION public.app_branch_scope_of(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_branch_scope_of(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.app_current_branch_scope()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.app_branch_scope_of(public.app_current_staff_id());
$function$;
