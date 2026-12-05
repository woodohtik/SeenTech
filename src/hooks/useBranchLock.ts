import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase/client';
import { useStaff } from '../contexts/StaffContext';

/**
 * seen-reports-by-role-study.md, phase 2 (ف3): the branch the signed-in
 * employee is locked to -- the database's own rule (app_current_branch_scope:
 * a branch manager with a branch, in a shop of two branches or more) -- or
 * null for the whole shop; undefined while it is asked. Only a branch
 * manager can be locked, so no one else asks. The database applies the lock
 * itself; this only stops a screen offering a choice that is not there.
 */
export function useBranchLock(): string | null | undefined {
  const { currentStaff } = useStaff();
  const branchManager = currentStaff?.role === 'branch_manager';
  const { data } = useQuery({
    queryKey: ['branch_lock', currentStaff?.id],
    enabled: branchManager && !!currentStaff?.id,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data: branch, error } = await supabase.rpc('app_current_branch_scope');
      if (error) throw error;
      return (branch as string | null) ?? null;
    },
  });
  return branchManager ? data : null;
}
