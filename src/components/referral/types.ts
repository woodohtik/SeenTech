/** What the referral page shows, the same for a shop and a partner (seen-referral-program-fix-unify-task.md, phase 3). */
export interface DashboardReferral {
  id: string;
  status: string;
  reward_amount: number;
  created_at: string;
  qualified_until: string | null;
  /** The referred shop's trade name (question 4), when known. */
  shopName?: string | null;
}

export interface DashboardWithdrawal {
  id: string;
  status: string;
  amount: number;
  requested_at: string;
}

export interface DashboardWallet { balance: number; total_earned: number }

export interface DashboardSettings { enabled: boolean; rewardPerReferral: number; minWithdrawal: number }
