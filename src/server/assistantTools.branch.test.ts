import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-reports-by-role-study.md, phase 2 (ف3): the assistant reads with the
// server's key, so the database's branch lock does not reach it -- it asks
// for the employee's lock (app_branch_scope_of) and keeps every figure and
// list to that branch.

const calls: { rpc: Array<[string, any]>; match: any[] } = { rpc: [], match: [] };
let lock: string | null = null;

function builder(): any {
  const b: any = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'then') return (ok: any) => ok({ data: [], error: null, count: 0 });
      return (...args: any[]) => {
        if (prop === 'match') calls.match.push(args[0]);
        return b;
      };
    },
  });
  return b;
}

vi.mock('./supabase-admin.ts', () => ({
  supabaseAdmin: {
    rpc: vi.fn(async (name: string, args: any) => {
      calls.rpc.push([name, args]);
      if (name === 'app_branch_scope_of') return { data: lock, error: null };
      return { data: { totalSales: 0 }, error: null };
    }),
    from: vi.fn(() => builder()),
  },
}));
vi.mock('./middleware/requirePermission.ts', () => ({
  loadEffectivePermissions: async () => new Proxy({}, { get: () => true }),
}));

const { buildAssistantTools } = await import('./assistantTools');
const ctx = { tenantId: 'T', userId: 'U', userRole: 'branch_manager', staffId: 'S' };
const run = (t: any, input: any) => t.execute(input, { toolCallId: 'x', messages: [] });
const reportCalls = () => calls.rpc.filter(([n]) => n.startsWith('assistant_get_'));

beforeEach(() => { calls.rpc = []; calls.match = []; });

describe('the assistant answers a branch manager for their branch', () => {
  it('asks for the employee\'s lock', async () => {
    lock = 'BR-A';
    await buildAssistantTools(ctx);
    expect(calls.rpc).toContainEqual(['app_branch_scope_of', { p_staff_id: 'S' }]);
  });

  it('passes it to every sales and money report', async () => {
    lock = 'BR-A';
    const tools: any = await buildAssistantTools(ctx);
    await run(tools.getSalesSummary, { startDate: '2026-12-01', endDate: '2026-12-05' });
    await run(tools.getRevenueReport, { startDate: '2026-12-01', endDate: '2026-12-05' });
    await run(tools.getDailyClosingReport, { date: '2026-12-05' });
    await run(tools.getTopSellingItems, { startDate: '2026-12-01', endDate: '2026-12-05' });
    await run(tools.comparePeriods, { periodAStart: '2026-12-01', periodAEnd: '2026-12-05', periodBStart: '2026-11-01', periodBEnd: '2026-11-05' });
    expect(reportCalls()).toHaveLength(6);
    for (const [name, args] of reportCalls()) expect(args.p_branch_id, name).toBe('BR-A');
  });

  it('keeps the order lists to it', async () => {
    lock = 'BR-A';
    const tools: any = await buildAssistantTools(ctx);
    await run(tools.searchInvoices, { customerName: 'x' });
    await run(tools.getPendingOrders, {});
    expect(calls.match).toEqual([{ branch_id: 'BR-A' }, { branch_id: 'BR-A' }]);
  });

  it('and with no lock (the owner, or a one-branch shop) reads the whole shop', async () => {
    lock = null;
    const tools: any = await buildAssistantTools({ ...ctx, userRole: 'owner' });
    await run(tools.getSalesSummary, { startDate: '2026-12-01', endDate: '2026-12-05' });
    await run(tools.getPendingOrders, {});
    expect(reportCalls()[0][1].p_branch_id).toBeNull();
    expect(calls.match).toEqual([{}]);
  });
});

// seen-assistant-admin-task.md, phase 3 (criterion 9): a tool the founder switched off is not given to the model,
// so a direct request to the server cannot prepare that draft.
describe('the founder\'s switches', () => {
  it('on, or not read: both drafts are there', async () => {
    const tools: any = await buildAssistantTools(ctx);
    expect(tools.draftInventoryItem).toBeDefined();
    expect(tools.draftInventoryImport).toBeDefined();
  });
  it('off: the draft is gone from the server\'s tools', async () => {
    const tools: any = await buildAssistantTools({ ...ctx, switches: { tool_add_item: false, tool_excel_import: false } });
    expect(tools.draftInventoryItem).toBeUndefined();
    expect(tools.draftInventoryImport).toBeUndefined();
    expect(tools.getSalesSummary).toBeDefined();
  });
});
