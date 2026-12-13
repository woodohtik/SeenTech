import { describe, expect, test, vi } from 'vitest';

// seen-permissions-audit-2026-12-10-task.md, phase 3: the stock adjustments are
// read with the service role, so the route itself asks for inventory.view.
const maps: Record<string, Record<string, boolean>> = {
  tailor: { 'orders.view': true, 'orders.update_status': true },
  warehouse: { 'inventory.view': true, 'inventory.edit': true },
};
const rows = [{ id: 'adj-1', tenant_id: 't1' }];

vi.mock('../middleware/authMiddleware.ts', () => ({ authenticate: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock('../supabase-admin.ts', () => {
  const chain: any = {};
  for (const m of ['select', 'eq', 'order']) chain[m] = () => chain;
  chain.maybeSingle = async () => ({ data: { tenant_id: 't1' }, error: null });
  chain.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok);
  return {
    supabaseAdmin: {
      rpc: async (_fn: string, args: { p_staff_id: string }) => ({ data: maps[args.p_staff_id] ?? {}, error: null }),
      from: () => chain,
    },
  };
});

import { registerInventoryAdjustmentRoutes } from './inventoryAdjustments';

type Handler = (req: any, res: any, next: () => void) => unknown;
const routes = new Map<string, Handler[]>();
registerInventoryAdjustmentRoutes({ get: (path: string, ...h: Handler[]) => routes.set(path, h) } as any);

async function call(path: string, user: Record<string, unknown>) {
  const res: any = { statusCode: 200, body: undefined };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: unknown) => { res.body = b; return res; };
  const req = { user, params: { id: 'adj-1' } };
  for (const h of routes.get(path)!) {
    let next = false;
    await h(req, res, () => { next = true; });
    if (!next) break;
  }
  return res;
}

describe('/api/inventory-adjustments', () => {
  const tailor = { role: 'tailor', staffId: 'tailor', tenantId: 't1' };
  const warehouse = { role: 'warehouse_manager', staffId: 'warehouse', tenantId: 't1' };

  for (const path of ['/api/inventory-adjustments', '/api/inventory-adjustments/:id/items']) {
    test(`${path}: a tailor (no inventory.view) gets 403 and nothing is read`, async () => {
      const res = await call(path, tailor);
      expect(res.statusCode).toBe(403);
      expect(res.body?.permission).toBe('inventory.view');
    });

    test(`${path}: the warehouse manager gets the rows`, async () => {
      const res = await call(path, warehouse);
      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual(rows);
    });
  }
});
