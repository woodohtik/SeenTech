import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * seen-reports-by-role-study.md, ف4: with reports.inventory alone (the
 * warehouse keeper), the reports load the stock, the suppliers and the
 * purchases -- not the orders, customers, staff, returns or payouts -- and
 * keep them apart from the full bundle a manager left on the same device.
 */
const tables: string[] = [];
const saved: string[] = [];
const builder = (): any => {
  const b: any = {};
  for (const m of ['select', 'eq', 'order', 'or']) b[m] = () => b;
  b.then = (ok: (v: unknown) => void) => ok({ data: [], error: null });
  return b;
};
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: (t: string) => { tables.push(t); return builder(); } } }));
vi.mock('../../lib/offline/lastKnownCache', () => ({
  saveLastKnown: (_tenant: string, key: string) => { saved.push(key); },
  lastKnownInitial: () => ({}),
}));

const { loadReportsData, REPORTS_CACHE_KEY } = await import('./useReportsData');
const t = ((k: string) => k) as never;

beforeEach(() => { tables.length = 0; saved.length = 0; });

describe('loadReportsData', () => {
  it('the whole reports: every table, as before', async () => {
    await loadReportsData('t1', t, 'all');
    expect(tables.sort()).toEqual(['customers', 'inventory_items', 'order_items', 'orders', 'purchase_orders', 'roles', 'sales_returns', 'shift_entries', 'staff', 'suppliers']);
    expect(saved).toEqual(['reports_data']);
  });

  it('the stock and suppliers only: three tables, its own cache', async () => {
    const data = await loadReportsData('t1', t, 'inventory');
    expect(tables.sort()).toEqual(['inventory_items', 'purchase_orders', 'suppliers']);
    expect(data.orders).toEqual([]);
    expect(data.customers).toEqual([]);
    expect(saved).toEqual([REPORTS_CACHE_KEY.inventory]);
    expect(REPORTS_CACHE_KEY.inventory).not.toBe(REPORTS_CACHE_KEY.all);
  });
});
