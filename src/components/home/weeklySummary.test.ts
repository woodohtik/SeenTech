import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../../lib/tenantRow', () => ({ readTenantRow: vi.fn() }));
import { lastFullWeek, toWeekly, weeklyText } from './weeklySummary';

// seen-reports-by-role-study.md, section 6 and phase 6b: the owner's week.
describe('the last full week (Saturday to Friday, Riyadh)', () => {
  it('on a Sunday: the week that ended on Friday', () => {
    expect(lastFullWeek('2026-12-06')).toEqual({ from: '2026-11-28', to: '2026-12-04' });
  });
  it('on a Saturday: the week that ended yesterday', () => {
    expect(lastFullWeek('2026-12-05')).toEqual({ from: '2026-11-28', to: '2026-12-04' });
  });
  it('on a Friday: the week before, not the one still running', () => {
    expect(lastFullWeek('2026-12-04')).toEqual({ from: '2026-11-21', to: '2026-11-27' });
  });
});

const money = {
  sales: { orders: 12, net: 4600, net_ex_tax: 4000 },
  on_time: { delivered: 10, on_time: 8 },
} as never;
const attention = {
  cash: { flagged: [{}, {}], by_cashier: [{ total: -15, short: -20, over: 5 }, { total: 5, short: 0, over: 5 }] },
  tailors_ready: [{ tailor_id: 't1', tailor_name: 'Tailor A', orders: 7 }, { tailor_id: 't2', tailor_name: 'Tailor B', orders: 3 }],
} as never;

describe("the week's summary", () => {
  it('sales, on time and late, the best tailor, the cash differences', () => {
    expect(toWeekly({ from: '2026-11-28', to: '2026-12-04' }, money, attention)).toEqual({
      from: '2026-11-28', to: '2026-12-04', orders: 12, net: 4600, delivered: 10, onTime: 8, onTimePct: 80, late: 2,
      bestTailor: { name: 'Tailor A', orders: 7 }, cashFlagged: 2, cashShort: -20, cashOver: 10,
    });
  });

  it('no deliveries: no percentage; no tailor: none', () => {
    const w = toWeekly({ from: 'a', to: 'b' }, { sales: { orders: 0, net: 0 }, on_time: { delivered: 0, on_time: 0 } } as never,
      { cash: { flagged: [], by_cashier: [] }, tailors_ready: [] } as never);
    expect(w.onTimePct).toBeNull();
    expect(w.bestTailor).toBeNull();
  });

  it('the WhatsApp text has every line', () => {
    const t = (k: string, o?: Record<string, unknown>) => `${k}${o ? JSON.stringify(o) : ''}`;
    const text = weeklyText(t as never, toWeekly({ from: '2026-11-28', to: '2026-12-04' }, money, attention), (n) => `SAR ${n}`);
    for (const part of ['home.weekly.title', 'SAR 4600', '"pct":80', '"count":2', 'Tailor A', 'SAR 20', 'SAR 10']) expect(text).toContain(part);
  });
});
