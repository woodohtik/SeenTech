import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-assistant-speed-task.md, phase 3 item 5: «ملخص اليوم» -- today's
// sales, the orders in progress (and so the late ones) and the items running
// low, in one tool call instead of three in a row. Each part keeps its own
// tool's permission, branch and audit row, and its own result shape (the
// page shows the same three cards).

let perms: Record<string, boolean> = {};
let failLowStock = false;
const rpc = vi.fn(async (name: string, _args: any) => {
  if (name === 'app_branch_scope_of') return { data: null, error: null };
  if (name === 'assistant_get_sales_summary') return { data: { totalSales: 500, invoiceCount: 3 }, error: null };
  if (name === 'assistant_get_low_stock_alerts') return failLowStock ? { data: null, error: { message: 'down' } } : { data: [{ name: 'قماش' }], error: null };
  return { data: null, error: null };
});
const orders = [{ order_number: 'A1', customer_name: 'سالم', status: 'in_progress', delivery_date: '2026-12-01', total_amount: 100, remaining_amount: 50 }];
function builder(): any {
  const b: any = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'then') return (ok: any) => ok({ data: orders, error: null });
      return () => b;
    },
  });
  return b;
}
const insert = vi.fn(async () => ({ error: null }));

vi.mock('./supabase-admin.ts', () => ({
  supabaseAdmin: { rpc, from: vi.fn((table: string) => (table === 'assistant_tool_calls' ? { insert } : builder())) },
}));
vi.mock('./middleware/requirePermission.ts', () => ({ loadEffectivePermissions: async () => perms }));
vi.mock('./assistantContext.ts', () => ({ shopToday: () => '2026-12-13' }));

const { buildAssistantTools } = await import('./assistantTools');
const { newToolCallLog } = await import('./assistantToolGuard');
const run = (t: any) => t.execute({}, { toolCallId: 'x', messages: [] });

beforeEach(() => { rpc.mockClear(); insert.mockClear(); perms = {}; failLowStock = false; });

describe('getTodaySummary', () => {
  it('gives the owner all three parts, each in its own tool\'s shape, for today', async () => {
    const tools: any = await buildAssistantTools({ tenantId: 'T', userId: 'U', userRole: 'owner' });
    const r = await run(tools.getTodaySummary);
    expect(r.parts.map((p: any) => p.name)).toEqual(['getSalesSummary', 'getPendingOrders', 'getLowStockAlerts']);
    expect(r.parts[0].result).toEqual({ totalSales: 500, invoiceCount: 3, appliedStartDate: '2026-12-13', appliedEndDate: '2026-12-13' });
    expect(r.parts[1].result).toEqual({ count: 1, orders });
    expect(r.parts[2].result).toEqual({ count: 1, items: [{ name: 'قماش' }] });
    expect(r.failedParts).toEqual([]);
    expect(rpc).toHaveBeenCalledWith('assistant_get_sales_summary', expect.objectContaining({ p_start: '2026-12-13', p_end: '2026-12-13' }));
  });

  it('a part the employee may not see comes back refused, the others still answer', async () => {
    perms = { 'orders.view': true };
    const toolLog = newToolCallLog();
    const tools: any = await buildAssistantTools({ tenantId: 'T', userId: 'U', userRole: 'cashier', staffId: 'S', toolLog });
    const r = await run(tools.getTodaySummary);
    expect(r.parts[1].result.count).toBe(1);
    expect(r.parts[2].result.denied).toBe(true);
    // the sales part follows getSalesSummary: today only, never refused
    expect(r.parts[0].result.appliedStartDate).toBe('2026-12-13');
    // one audit row per part, plus the summary's own; the refusal included
    expect(toolLog.map((x) => [x.tool_name, x.denied])).toEqual(expect.arrayContaining([
      ['getTodaySummary', false], ['getSalesSummary', false], ['getPendingOrders', false], ['getLowStockAlerts', true],
    ]));
    expect(toolLog).toHaveLength(4);
  });

  it('a part that fails to read is left out and named, not thrown', async () => {
    failLowStock = true;
    const tools: any = await buildAssistantTools({ tenantId: 'T', userId: 'U', userRole: 'owner' });
    const r = await run(tools.getTodaySummary);
    expect(r.parts.map((p: any) => p.name)).toEqual(['getSalesSummary', 'getPendingOrders']);
    expect(r.failedParts).toEqual(['getLowStockAlerts']);
  });
});
