import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-full-live-test-2026-12-13-task.md, س1: saving an order took 8 to 10 seconds; the calls that ran one after another
// for nothing now run together or are not waited on.
const order: string[] = [];
let releasePing: (v: boolean) => void = () => {};
vi.mock('../lib/offline/connectivity', () => ({ checkConnectivityNow: () => { order.push('ping'); return new Promise<boolean>((r) => { releasePing = r; }); } }));
const stock = vi.hoisted(() => ({ available: true }));
vi.mock('./inventoryService', () => ({ checkStockAvailability: async () => { order.push('stock'); return { available: stock.available, missingItems: stock.available ? [] : ['قماش'] }; } }));
const insert = vi.fn(() => new Promise(() => {})); // a notification that never answers
vi.mock('../lib/supabase/client', () => ({
  supabase: {
    rpc: () => ({ abortSignal: async () => { order.push('create'); return { data: { order: { id: 'o1', order_number: 167 } }, error: null, status: 200 }; } }),
    from: () => ({ insert }),
  },
}));
vi.mock('../lib/offline/outbox', () => ({ isNetworkFailure: () => false, enqueueTailoringOrder: vi.fn(), SALE_TIMEOUT_MS: 15000 }));
vi.mock('../utils/orderNotify', () => ({ notifyNewOrderForStaff: vi.fn() }));
vi.mock('./analyticsService', () => ({ analytics: { track: vi.fn() }, AnalyticsEvent: {} }));
vi.mock('../utils/notificationText', () => ({ notificationRecord: () => ({}) }));
vi.mock('i18next', () => ({ default: { t: (k: string) => k } }));

import { createTailoringOrder } from './tailoringOrderService';

afterEach(() => { order.length = 0; insert.mockClear(); });

const input = {
  orderId: 'op-1', tenantId: 't1', staff: { id: 's1', name: 'الفوز', branchId: 'b1' }, customer: { id: 'c1', name: 'محمد' },
  inventoryStrategy: 'centralized', statusKey: 'new', legacyStatus: 'pending', items: [{ fabric: 'custom', price: 150, quantity: 1 }],
  totals: { itemsTotal: 150, discount: 0, subtotal: 130.43, vat: 19.57, total: 150, taxRate: 15, offerDiscount: 0 },
  paidAmount: 50, paymentMethod: 'cash', confirmShortage: async () => true,
} as any;

describe('saving an order', () => {
  it('nothing short in stock: no connection check on the way (it held a save on staging for 2.1 s)', async () => {
    await createTailoringOrder(input);
    expect(order).toEqual(['stock', 'create']);
  });
  it('something short: the connection is checked before asking, so an offline save shows no false shortage', async () => {
    stock.available = false;
    const confirmShortage = vi.fn(async () => true);
    const saving = createTailoringOrder({ ...input, confirmShortage });
    await vi.waitFor(() => expect(order).toEqual(['stock', 'ping']));
    releasePing(false);
    await saving;
    expect(confirmShortage).not.toHaveBeenCalled();
    stock.available = true;
  });
  it('the new-order notification is not waited on', async () => {
    const saving = createTailoringOrder(input);
    const result = await Promise.race([saving, new Promise((r) => setTimeout(() => r('waited'), 200))]);
    expect(result).not.toBe('waited');
    expect(insert).toHaveBeenCalled();
  });
});

describe('timing a save on staging', () => {
  it('«seen-order:checked» and «seen-order:created» are marked', async () => {
    performance.clearMarks();
    await createTailoringOrder(input);
    const names = performance.getEntriesByType('mark').map((m) => m.name);
    expect(names).toEqual(expect.arrayContaining(['seen-order:checked', 'seen-order:created']));
  });
});
