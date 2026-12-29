import { describe, expect, it } from 'vitest';
import { budgetAlert, type BudgetState } from './budgetAlert';

// seen-assistant-admin-task.md, phase 3 item 3 (criterion 9): the bell at 50, 80 and 100% of the month's budget.
const t = (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key);
const state = (p: Partial<BudgetState>): BudgetState => ({ month: '2026-12-01', costSar: 48.75, budgetSar: 60, action: 'alert', level: 80, checkedAt: '2026-12-29T09:00:00Z', ...p });

describe("Salem's budget in the bell", () => {
  it('a level reached: one alert, its own id per month and level', () => {
    const a = budgetAlert(state({}), t)!;
    expect(a.id).toBe('assistant-budget-2026-12-80');
    expect(a.title).toContain('"level":80');
    expect(a.message).toContain('"cost":"48.75"');
    expect(a.message).toContain('"budget":"60.00"');
    expect(budgetAlert(state({ level: 100, costSar: 61 }), t)!.id).toBe('assistant-budget-2026-12-100');
  });
  it('at 100% with «stop»: the alert says Salem is stopped', () => {
    expect(budgetAlert(state({ level: 100, action: 'stop' }), t)!.message).toContain('body_stop');
    expect(budgetAlert(state({ level: 100, action: 'alert' }), t)!.message).not.toContain('body_stop');
  });
  it('nothing under 50%, with no budget, or when the read failed', () => {
    expect(budgetAlert(state({ level: null }), t)).toBeNull();
    expect(budgetAlert(state({ budgetSar: null, level: null }), t)).toBeNull();
    expect(budgetAlert(null, t)).toBeNull();
  });
});
