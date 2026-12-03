import { describe, expect, it } from 'vitest';
import { growth, trendLabel } from './dashboardStats';

// seen-live-audit-round4-2026-12-03-task.md, M8: revenue 0 against 0 last
// month read «+100%».
const t = ((k: string) => k) as any;

describe('the dashboard trend', () => {
  it('nothing against nothing is 0%, not +100%', () => {
    expect(growth(0, 0)).toBe(0);
    expect(trendLabel(growth(0, 0), t)).toBe('+0%');
  });

  it('something against nothing is «new», not a percentage', () => {
    expect(growth(60, 0)).toBeNull();
    expect(trendLabel(growth(60, 0), t)).toBe('dashboard.trend_new');
  });

  it('a real change keeps its percentage and sign', () => {
    expect(trendLabel(growth(150, 100), t)).toBe('+50%');
    expect(trendLabel(growth(50, 100), t)).toBe('-50%');
  });
});
