/**
 * The free plan is the 14-day trial (seen-live-audit-round2-2026-12-02-task.md, T4):
 * the header counted the trial down while the subscription page said «اشتراك
 * نشط». Both ask this now. A shop with no plan yet is on the trial too.
 */
export function isTrialPlanId(planId: string | null | undefined): boolean {
  return !planId || planId === 'free' || planId.includes('trial');
}
