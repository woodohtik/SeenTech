import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

// seen-salem-actions-inventory-task.md, phase 1: the add-item save moved out of AddItemModal word for word,
// so the inventory screen and Salem's card write the same rows (the item, every branch, the opening
// balance, «مبروك» for the first fabric).
vi.mock('../lib/barcode', () => ({ generateInternalBarcode: vi.fn(async () => '2000000000015') }));
vi.mock('../components/Inventory/generateSKU', () => ({ generateSKU: () => '12345678' }));
const celebrateStockItem = vi.fn();
vi.mock('../components/celebrate/celebrate', () => ({ celebrateStockItem: (...a: unknown[]) => celebrateStockItem(...a) }));

import { createInventoryItem, defaultItemForm } from './inventoryCreate';

type Call = { table: string; op: string; payload?: unknown };
function fakeClient(opts: { itemError?: unknown; openingError?: unknown } = {}) {
  const calls: Call[] = [];
  const client: any = {
    from: (table: string) => ({
      insert: (payload: unknown) => {
        calls.push({ table, op: 'insert', payload });
        const res = { data: table === 'inventory_items' ? { id: 'item-1', ...(payload as object) } : null, error: table === 'inventory_items' ? opts.itemError ?? null : null };
        return { select: () => ({ single: async () => res }), then: (ok: (v: unknown) => unknown) => ok(res) };
      },
    }),
    rpc: async (name: string, args: unknown) => { calls.push({ table: name, op: 'rpc', payload: args }); return { error: opts.openingError ?? null }; },
  };
  return { client, calls };
}

const branches = [{ id: 'b-side', is_main: false }, { id: 'b-main', is_main: true }];
const ctx = { tenantId: 't1', branches, currentStaff: { id: 's1', name: 'فهد' } };
const strip = (p: any) => { const { updated_at, ...rest } = p; return rest; };

beforeEach(() => { celebrateStockItem.mockReset(); vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') }); });

describe('createInventoryItem', () => {
  it('a fabric by the roll: the same item row the add screen wrote', async () => {
    const { client, calls } = fakeClient();
    const form = { ...defaultItemForm(), name: 'ياباني أبيض', category: 'fabric', unit: 'roll', rollContent: 30, contentUnit: 'yard' as const, pricePerUnit: 45, costPrice: 30, sku: 'AB-778', barcode: '6281234567890', openingBalance: 4 };
    const { item, openingSaved } = await createInventoryItem(client, form, ctx);
    expect(item.id).toBe('item-1');
    expect(openingSaved).toBe(true);
    const row = calls[0];
    expect(row.table).toBe('inventory_items');
    expect(strip(row.payload)).toMatchInlineSnapshot(`
      {
        "adds_to_urgent": false,
        "barcode": "6281234567890",
        "base_unit": "meter",
        "category": "fabric",
        "category_key": "fabric",
        "chest_style": undefined,
        "collar_type": undefined,
        "content_unit": "yard",
        "conversion_rate": 27.432,
        "cuff_type": undefined,
        "description": "__INVENTORY_METADATA__:{"costPrice":30,"taxType":"exclusive","originalDescription":""}",
        "fabric_width_cm": null,
        "images": [],
        "is_service": false,
        "min_threshold": 0,
        "name": "ياباني أبيض",
        "opening_balance": 0,
        "pocket_type": undefined,
        "price_per_unit": 45,
        "quantity": 0,
        "show_in_pos": true,
        "sku": "778",
        "supplier_id": null,
        "tenant_id": "t1",
        "track_rolls": false,
        "unit": "roll",
        "wholesale_price": null,
      }
    `);
    // «مبروك» only after the item exists, from the row the server returned.
    expect(celebrateStockItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-1' }), false);
    // Every branch, quantity 0.
    expect((calls[1].payload as any[]).map(strip)).toEqual([
      { branch_id: 'b-side', item_id: 'item-1', quantity: 0, tenant_id: 't1' },
      { branch_id: 'b-main', item_id: 'item-1', quantity: 0, tenant_id: 't1' },
    ]);
    // 4 rolls of 30 yards = 120 yards, kept in metres (the base unit) on the main branch.
    expect(calls[2]).toEqual({ table: 'record_opening_balance', op: 'rpc', payload: { p_item_id: 'item-1', p_branch_id: 'b-main', p_quantity: 109.728 } });
    expect(calls).toHaveLength(3);
  });

  it('a ready product with nothing optional: generated SKU and barcode, no opening balance', async () => {
    const { client, calls } = fakeClient();
    const form = { ...defaultItemForm(), name: 'ثوب جاهز', category: 'ready_made', unit: 'piece', pricePerUnit: 120 };
    await createInventoryItem(client, form, ctx);
    const row = calls[0].payload as any;
    expect(row.sku).toBe('12345678');
    expect(row.barcode).toBe('2000000000015');
    expect(row.unit).toBe('piece');
    expect(row.collar_type).toBe('');
    expect(calls.map((c) => c.op)).toEqual(['insert', 'insert']);
  });

  it('the item refused: thrown, no branch rows and no «مبروك»', async () => {
    const { client, calls } = fakeClient({ itemError: { code: '42501', message: 'denied' } });
    await expect(createInventoryItem(client, { ...defaultItemForm(), name: 'x', pricePerUnit: 1 }, ctx)).rejects.toEqual({ code: '42501', message: 'denied' });
    expect(calls).toHaveLength(1);
    expect(celebrateStockItem).not.toHaveBeenCalled();
  });

  it('the opening balance refused: the item stays, openingSaved false (the screen says so)', async () => {
    const { client } = fakeClient({ openingError: { message: 'no' } });
    const { openingSaved } = await createInventoryItem(client, { ...defaultItemForm(), name: 'x', pricePerUnit: 1, openingBalance: 2 }, ctx);
    expect(openingSaved).toBe(false);
  });

  it('variants take the opening balance themselves (the advanced mode, unchanged)', async () => {
    const { client, calls } = fakeClient();
    await createInventoryItem(client, { ...defaultItemForm(), name: 'x', pricePerUnit: 1, openingBalance: 2 }, { ...ctx, openingOnVariants: true });
    expect(calls.some((c) => c.op === 'rpc')).toBe(false);
  });
});

describe('AddItemModal uses it', () => {
  it('the save goes through createInventoryItem, and the first fabric is still celebrated there', () => {
    const modal = readFileSync('src/components/Inventory/AddItemModal.tsx', 'utf8');
    expect(modal).toContain('createInventoryItem(supabase,');
    expect(modal).not.toContain('.from("inventory_items")');
    const service = readFileSync('src/services/inventoryCreate.ts', 'utf8');
    expect(service).toMatch(/if \(itemError\) throw itemError;\s*\n\s*void celebrateStockItem\(item, readyMade\);/); // a ready-made shop: its first product
  });
});
