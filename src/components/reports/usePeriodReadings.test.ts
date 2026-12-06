import { describe, expect, it, vi } from 'vitest';

vi.mock('../home/moneyReadings', () => ({ loadMoneyReadings: vi.fn(), riyadhDate: () => '2026-12-06' }));
import { MAX_PERIOD_DAYS, periodOf } from './usePeriodReadings';

// seen-reports-by-role-study.md, phase 5d: the reports page's «من / إلى» as the
// database takes it (report_money_readings: at most MAX_PERIOD_DAYS days).
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

describe('the reports period', () => {
  it('takes the dates as they are', () => {
    expect(periodOf('2026-12-01', '2026-12-06')).toEqual({ from: '2026-12-01', to: '2026-12-06' });
  });

  it('with no end, ends today (Riyadh)', () => {
    expect(periodOf('2026-12-01', '').to).toBe('2026-12-06');
  });

  // Golden 18 red in CI 47638173084: no «من» sent 2000-01-01, over ten years.
  it('with no start, starts as far back as the database reads', () => {
    const p = periodOf('', '');
    expect(p.to).toBe('2026-12-06');
    expect(days(p.from, p.to)).toBe(MAX_PERIOD_DAYS);
  });

  it('a start further back than that is brought to it', () => {
    const p = periodOf('1990-01-01', '2026-12-06');
    expect(days(p.from, p.to)).toBe(MAX_PERIOD_DAYS);
  });
});
