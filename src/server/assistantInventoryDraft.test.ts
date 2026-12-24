import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

// seen-salem-actions-inventory-task.md, phase 2: Salem's two inventory tools prepare and check a draft;
// they never write (the card in the browser saves, with the employee's session).

let rows: Record<string, any[]> = {};
const queries: Array<{ table: string; ops: string[] }> = [];
function builder(table: string): any {
  const q = { table, ops: [] as string[] };
  queries.push(q);
  const b: any = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') return (ok: any) => ok({ data: rows[table] ?? [], error: null });
      return (...args: any[]) => { q.ops.push(`${prop}(${args.map((a) => JSON.stringify(a)).join(',')})`); return b; };
    },
  });
  return b;
}
vi.mock('./supabase-admin.ts', () => ({ supabaseAdmin: { from: vi.fn((t: string) => builder(t)), rpc: vi.fn() } }));
let perms: Record<string, boolean> = {};
vi.mock('./middleware/requirePermission.ts', () => ({ loadEffectivePermissions: async () => perms }));

const { buildInventoryDraftTools, NO_CREATE_PERMISSION } = await import('./assistantInventoryDraft');
const { z } = await import('zod');
const { tool } = await import('ai');
const run = (t: any, input: any) => t.execute(input, { toolCallId: 'x', messages: [] });
const ctxFor = (role: string) => ({ tenantId: 'T', userId: 'U', userRole: role, staffId: 'S', toolLog: [] as any[] });

beforeEach(() => { rows = {}; queries.length = 0; perms = {}; });

describe('draftInventoryItem', () => {
  it('without inventory.create: refused, with the sentence for the employee, and logged', async () => {
    const ctx = ctxFor('cashier');
    const { draftInventoryItem } = buildInventoryDraftTools(ctx, z, tool);
    const out = await run(draftInventoryItem, { name: 'ثوب', kind: 'product', pricePerUnit: 120 });
    expect(out).toEqual({ denied: true, message: NO_CREATE_PERMISSION });
    expect(NO_CREATE_PERMISSION).toBe('ما عندك صلاحية تضيف أصناف، كلّم صاحب المحل.');
    expect(ctx.toolLog[0]).toMatchObject({ tool_name: 'draftInventoryItem', denied: true, deny_reason: 'insufficient_permission' });
    expect(queries).toHaveLength(0);
  });

  it('what is missing, all of it at once (the roll content for a fabric by the roll)', async () => {
    const { draftInventoryItem } = buildInventoryDraftTools(ctxFor('owner'), z, tool);
    const out = await run(draftInventoryItem, { name: 'ياباني أبيض', kind: 'fabric' });
    expect(out.missing).toEqual(['pricePerUnit', 'rollContent']);
    expect(out.draft).toMatchObject({ name: 'ياباني أبيض', kind: 'fabric', unit: 'roll' });
  });

  it('an employee with inventory.create gets a full draft, nothing missing, no duplicate', async () => {
    perms = { 'inventory.create': true };
    const ctx = ctxFor('cashier');
    const { draftInventoryItem } = buildInventoryDraftTools(ctx, z, tool);
    const out = await run(draftInventoryItem, { name: 'ياباني أبيض', kind: 'fabric', pricePerUnit: 45, rollContent: 30, openingQuantity: 4 });
    expect(out).toMatchObject({ missing: [], duplicates: [], supplier: null });
    expect(out.draft).toMatchObject({ pricePerUnit: 45, rollContent: 30, openingQuantity: 4, taxType: 'exclusive', minThreshold: 0 });
    expect(ctx.toolLog[0]).toMatchObject({ tool_name: 'draftInventoryItem', denied: false });
  });

  it('an item with the same name, SKU or barcode in this shop: said, before any draft is saved', async () => {
    rows.inventory_items = [{ id: 'i1', name: 'ياباني أبيض', sku: '778', barcode: '62800' }];
    const { draftInventoryItem } = buildInventoryDraftTools(ctxFor('owner'), z, tool);
    const out = await run(draftInventoryItem, { name: 'ياباني أبيض', kind: 'fabric', pricePerUnit: 45, rollContent: 30 });
    expect(out.duplicates).toEqual([{ name: 'ياباني أبيض', sku: '778', barcode: '62800' }]);
    expect(out.ready).toBe(false);
    const q = queries.find((x) => x.table === 'inventory_items')!;
    expect(q.ops).toContain('eq("tenant_id","T")');
    // The employee said it is a new one: the card may show.
    const again = await run(draftInventoryItem, { name: 'ياباني أبيض', kind: 'fabric', pricePerUnit: 45, rollContent: 30, allowDuplicate: true });
    expect(again.ready).toBe(true);
  });

  it('ready only when nothing is missing and no question is pending', async () => {
    const { draftInventoryItem } = buildInventoryDraftTools(ctxFor('owner'), z, tool);
    expect((await run(draftInventoryItem, { name: 'ثوب', kind: 'product' })).ready).toBe(false);
    expect((await run(draftInventoryItem, { name: 'ثوب', kind: 'product', pricePerUnit: 120 })).ready).toBe(true);
    expect((await run(draftInventoryItem, { name: 'ثوب', kind: 'product', pricePerUnit: 120, supplierName: 'مورد ما' })).ready).toBe(false);
  });

  it('a supplier named: found and linked, or not_found (never a new supplier)', async () => {
    rows.suppliers = [{ id: 'sup1', name: 'مؤسسة النسيج' }];
    const { draftInventoryItem } = buildInventoryDraftTools(ctxFor('owner'), z, tool);
    const found = await run(draftInventoryItem, { name: 'ثوب', kind: 'product', pricePerUnit: 120, supplierName: 'النسيج' });
    expect(found.supplier).toEqual({ id: 'sup1', name: 'مؤسسة النسيج' });
    expect(found.draft.supplierId).toBe('sup1');
    rows.suppliers = [];
    const missing = await run(draftInventoryItem, { name: 'ثوب', kind: 'product', pricePerUnit: 120, supplierName: 'مورد ما' });
    expect(missing.supplier).toBe('not_found');
    expect(missing.draft).not.toHaveProperty('supplierId');
  });
});

describe('draftInventoryImport', () => {
  it('needs inventory.create', async () => {
    const { draftInventoryImport } = buildInventoryDraftTools(ctxFor('cashier'), z, tool);
    expect(await run(draftInventoryImport, { fileId: 'f-1', columnOverrides: {}, defaults: {}, skipInvalid: true })).toEqual({ denied: true, message: NO_CREATE_PERMISSION });
  });
  it('gives back what the browser applies (the rows never reach the server)', async () => {
    const { draftInventoryImport } = buildInventoryDraftTools(ctxFor('owner'), z, tool);
    const input = { fileId: 'f-1', columnOverrides: { 'اللون': 'description' }, defaults: { price: 25, unit: 'piece' }, skipInvalid: true };
    expect(await run(draftInventoryImport, input)).toEqual({ ready: true, ...input });
    expect(queries).toHaveLength(0);
  });
});

describe('the tools never write', () => {
  it('no insert, update, upsert, delete or write rpc in the file', () => {
    const src = readFileSync('src/server/assistantInventoryDraft.ts', 'utf8');
    expect(src).not.toMatch(/\.(insert|update|upsert|delete)\s*\(/);
    expect(src).not.toMatch(/\.rpc\s*\(/);
  });
});
