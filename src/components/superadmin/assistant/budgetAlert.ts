import { getAuthHeader } from '../../assistant/useAssistantStatus';

/* seen-assistant-admin-task.md, phase 3 item 3: the month's budget in the bell, at 50, 80 and 100%. There is no
   admin email in the server, so the bell is where it shows. Each level is its own alert (read one, the next is
   new); a new month starts over. */
export interface BudgetState {
  month: string | null; costSar: number; budgetSar: number | null; action: 'alert' | 'stop'; level: 50 | 80 | 100 | null; checkedAt: string;
}
type T = (key: string, o?: Record<string, unknown>) => string;

export function budgetAlert(s: BudgetState | null | undefined, t: T) {
  if (!s || !s.level || !s.month || !s.budgetSar) return null;
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.budget_alert.${key}`, o);
  const stopped = s.level === 100 && s.action === 'stop';
  return {
    id: `assistant-budget-${s.month.slice(0, 7)}-${s.level}`,
    type: 'assistant_budget' as const,
    title: k('title', { level: s.level }),
    message: k(stopped ? 'body_stop' : 'body', { cost: s.costSar.toFixed(2), budget: s.budgetSar.toFixed(2) }),
    date: s.checkedAt,
    read: false,
    tenantId: '',
  };
}

export async function loadBudgetState(): Promise<BudgetState | null> {
  const res = await fetch('/api/super-admin/assistant-budget', { headers: await getAuthHeader() });
  if (!res.ok) return null; // the bell is never the place for a failure
  return { ...(await res.json()), checkedAt: new Date().toISOString() };
}
