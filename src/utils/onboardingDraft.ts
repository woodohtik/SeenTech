/**
 * The setup screen's draft (seen-full-live-audit-2026-12-02-task.md, M4):
 * refreshing the page wiped everything typed and went back to step 1. What
 * is typed and the step are kept on this device, per account, until the
 * setup is finished. Never the PIN; nothing leaves the browser.
 */
export type OnboardingDraft = { values: Record<string, unknown>; step: 1 | 2 | 3 };

const key = (userId: string) => `seen.onboarding.draft.${userId}`;
/** Not kept: a secret, and a number generated anew on each visit. */
const NOT_KEPT = new Set(['pin', 'customerId']);

export function writeOnboardingDraft(userId: string | undefined, values: Record<string, unknown>, step: number): void {
  if (!userId) return;
  const kept: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) if (!NOT_KEPT.has(k) && v !== undefined) kept[k] = v;
  try {
    localStorage.setItem(key(userId), JSON.stringify({ values: kept, step }));
  } catch { /* a full or closed storage: the form still works */ }
}

export function readOnboardingDraft(userId: string | undefined): OnboardingDraft | null {
  if (!userId) return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(key(userId)) || 'null');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const values = parsed.values;
    if (!values || typeof values !== 'object' || Array.isArray(values)) return null;
    const step = parsed.step === 2 || parsed.step === 3 ? parsed.step : 1;
    return { values, step };
  } catch {
    return null;
  }
}

export function clearOnboardingDraft(userId: string | undefined): void {
  if (!userId) return;
  try { localStorage.removeItem(key(userId)); } catch { /* nothing to clear */ }
}
