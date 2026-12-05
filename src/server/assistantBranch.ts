import { supabaseAdmin } from './supabase-admin.ts';

// seen-reports-by-role-study.md, phase 2 (ف3): a branch manager reads their
// own branch only. The assistant reads with the server's key, which the
// database's branch policies do not reach, so it asks the same rule the
// policies use (app_branch_scope_of, 20270210000002) and keeps to it.

/**
 * The branch the employee is locked to, or null for the whole shop (the
 * owner, every role but the branch manager, a branch manager with no branch,
 * a one-branch shop). A failed lookup is an error, never the whole shop.
 */
export async function assistantBranchScope(staffId: string | undefined): Promise<string | null> {
  if (!staffId) return null;
  const { data, error } = await supabaseAdmin.rpc('app_branch_scope_of', { p_staff_id: staffId });
  if (error) throw new Error(error.message);
  return (data as string | null) ?? null;
}

/** An orders query's filter for the lock: nothing when there is none. */
export function branchMatch(branch: string | null): Record<string, string> {
  return branch ? { branch_id: branch } : {};
}
