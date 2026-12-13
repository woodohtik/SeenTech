import { describe, expect, test, vi } from 'vitest';

// seen-full-live-test-2026-12-13-task.md, م1: the customer's link is sent how the order was paid,
// the way and the amount of each payment, and nothing else of the payments row.
const tables: Record<string, unknown> = {
  orders: { order_number: 167, order_date: '2026-12-13', total_amount: 150, tax_amount: 19.57, tax_rate: 0.15, tenant_id: 't1', customer_id: null },
  tenants: { name: 'محل', vat_number: null, phone: null, logo_url: null, is_tax_enabled: true },
  order_items: [],
  tax_invoices: null,
  payments: [{ method: 'cash', amount: '50.00' }, { method: 'network', amount: '100.00' }],
};
const selected: Record<string, string> = {};
const ordered: Record<string, string> = {};
vi.mock('../supabase-admin.ts', () => ({
  supabaseAdmin: {
    from: (table: string) => {
      const chain: any = {};
      chain.select = (cols: string) => { selected[table] = cols; return chain; };
      chain.eq = () => chain;
      chain.order = (col: string) => { ordered[table] = col; return chain; };
      chain.maybeSingle = async () => ({ data: tables[table], error: null });
      chain.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: tables[table], error: null }).then(ok);
      return chain;
    },
  },
}));
vi.mock('../rateLimits', () => ({ checkTrackingRateLimit: async () => ({ allowed: true, recordFailure: async () => {} }) }));
vi.mock('../../shared/taxRate.ts', () => ({ taxRatePercent: () => 15 }));

import { registerPublicInvoiceRoutes } from './public';

type Handler = (req: any, res: any) => unknown;
const routes = new Map<string, Handler>();
registerPublicInvoiceRoutes({ get: (path: string, h: Handler) => routes.set(path, h) } as any);

describe('/api/public/invoices/:id', () => {
  test('the order\'s payments: way and amount only', async () => {
    const res: any = { statusCode: 200 };
    res.status = (c: number) => { res.statusCode = c; return res; };
    res.json = (b: unknown) => { res.body = b; return res; };
    await routes.get('/api/public/invoices/:id')!({ params: { id: 'ord-167' }, headers: {}, socket: {} }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.order.payments).toEqual([{ method: 'cash', amount: 50 }, { method: 'network', amount: 100 }]);
    expect(selected.payments).toBe('method, amount');
    expect(ordered.payments).toBe('received_at'); // in the order paid, whatever order the rows come back in
  });
});
