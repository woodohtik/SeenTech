import { describe, expect, it, vi } from 'vitest';

const calls: Array<Record<string, unknown>> = [];
vi.mock('../../../lib/supabase/client', () => ({
  supabase: {
    rpc: (_name: string, args: Record<string, unknown>) => {
      calls.push(args);
      const net = args.p_from === '2026-12-10' ? 200 : 160;
      return Promise.resolve({ data: { sales: { net }, collected: { total: net, by_method: { cash: net } }, receivables: null, on_time: { delivered: 0, on_time: 0 } }, error: null });
    },
  },
}));

import { lateList, loadTodayVsLastWeek, onTimeRate, percentChange } from './ownerReadings';

describe('the owner\'s readings (seen-role-readings-gaps-task.md, Q1)', () => {
  it('today and the same day last week, each up to the same hour', async () => {
    const now = new Date('2026-12-10T09:30:00Z'); // 12:30 in Riyadh
    const r = await loadTodayVsLastWeek(now);
    expect(calls).toEqual([
      { p_from: '2026-12-10', p_to: '2026-12-10', p_until: '2026-12-10T09:30:00.000Z' },
      { p_from: '2026-12-03', p_to: '2026-12-03', p_until: '2026-12-03T09:30:00.000Z' },
    ]);
    expect(r.today.netSales).toBe(200);
    expect(r.lastWeek.netSales).toBe(160);
    expect(r.change).toBe(25);
  });

  it('a change only when last week had something', () => {
    expect(percentChange(200, 160)).toBe(25);
    expect(percentChange(80, 160)).toBe(-50);
    expect(percentChange(200, 0)).toBeNull();
  });

  it('the late list: every late order counted, what the loaded ones still owe', () => {
    const raw = { late: { ids: ['a', 'b'], by_tailor: [] } } as any;
    const byId = new Map([['a', { id: 'a', remainingAmount: 70 }], ['b', { id: 'b', remainingAmount: 50 }]]) as any;
    expect(lateList(raw, byId)).toMatchObject({ count: 2, remaining: 120 });
  });

  it('on time, in percent, only when something was delivered', () => {
    expect(onTimeRate({ delivered: 4, onTime: 3 })).toBe(75);
    expect(onTimeRate({ delivered: 0, onTime: 0 })).toBeNull();
  });
});
