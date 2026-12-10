import { expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, section 3.7. CI 47573181944: the purchase
// orders were asked for with status «confirmed», which purchase_order_status
// does not have (draft, sent, received, returned) -- a 400, and the warehouse
// keeper's page never loaded. Awaiting receipt is «sent».
// seen-demo-shop-task.md, phase 1: but no screen ever sets «sent» -- an order
// is saved as «مسودة (انتظار التأكيد)» and confirming it receives the goods --
// so the card was always empty. Awaiting receipt is draft, and sent.
const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
function builder(table: string): any {
  const b: any = new Proxy({}, {
    get(_t, method: string) {
      if (method === 'then') return (ok: (v: unknown) => void) => ok({ data: [], error: null });
      return (...args: unknown[]) => { calls.push({ table, method, args }); return b; };
    },
  });
  return b;
}
vi.mock('../../lib/supabase/client', () => ({
  supabase: { from: (t: string) => builder(t), rpc: () => Promise.resolve({ data: [], error: null }) },
}));

import { loadWarehouseData } from './useWarehouseData';

test('purchase orders awaiting receipt are the draft (and sent) ones -- only statuses the database has', async () => {
  await loadWarehouseData('T');
  const status = calls.filter((c) => c.table === 'purchase_orders' && c.args[0] === 'status');
  expect(status).toHaveLength(1);
  const asked = ([] as unknown[]).concat(status[0].args[1]);
  expect(asked).toEqual(['draft', 'sent']);
  for (const s of asked) expect(['draft', 'sent', 'received', 'returned']).toContain(s);
});
