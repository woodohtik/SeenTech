// Moved from App.tsx unchanged (seen-legacy-account-relink-task.md, phase 3), with two variants
// added: an old platform admin, and a shop whose setup is done but which was not found.
export type AccountIssueVariant = 'no_profile' | 'not_approved' | 'error' | 'legacy_admin' | 'setup_done_no_shop';

/** Which screen: a failed check first, then what AuthContext found (accountIssue), then no profile. */
export function accountIssueVariant({ resolveError, hasNoProfile, accountIssue }: {
  resolveError: string | null;
  hasNoProfile: boolean;
  accountIssue?: 'legacy_admin' | 'setup_done_no_shop' | null;
}): AccountIssueVariant {
  if (resolveError) return 'error';
  if (accountIssue) return accountIssue;
  return hasNoProfile ? 'no_profile' : 'not_approved';
}
