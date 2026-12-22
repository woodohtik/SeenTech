import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-first-time-celebrations-task.md, phase 2: «مبروك» for the order once it is saved on the server,
// never for a save that failed, and not for one waiting in the offline queue (the queue says it later).
const server = vi.hoisted(() => ({ answer: 'ok' as 'ok' | 'error' | 'offline', depositSkipped: false }));
vi.mock('../lib/supabase/client', () => ({
  supabase: {
    rpc: () => ({ abortSignal: async () => {
      if (server.answer === 'offline') throw new TypeError('Failed to fetch');
      if (server.answer === 'error') return { data: null, error: { message: 'boom', code: 'P0001' }, status: 400 };
      return { data: { order: { id: 'o1', order_number: 1 }, deposit_skipped: server.depositSkipped }, error: null, status: 200 };
    } }),
    from: () => ({ insert: async () => ({}) }),
  },
}));
vi.mock('./inventoryService', () => ({ checkStockAvailability: async () => ({ available: true, missingItems: [] }) }));
vi.mock('../lib/offline/outbox', () => ({
  isNetworkFailure: (e: unknown) => e instanceof TypeError, enqueueTailoringOrder: vi.fn(async () => {}), SALE_TIMEOUT_MS: 15000,
}));
vi.mock('../utils/orderNotify', () => ({ notifyNewOrderForStaff: vi.fn() }));
vi.mock('./analyticsService', () => ({ analytics: { track: vi.fn() }, AnalyticsEvent: {} }));
vi.mock('../utils/notificationText', () => ({ notificationRecord: () => ({}) }));
vi.mock('i18next', () => ({ default: { t: (k: string) => k } }));
const celebrate = vi.fn(async (..._a: unknown[]) => null);
vi.mock('../components/celebrate/celebrate', () => ({ celebrate: (...a: unknown[]) => celebrate(...a) }));

import { createTailoringOrder } from './tailoringOrderService';

afterEach(() => { celebrate.mockClear(); server.answer = 'ok'; server.depositSkipped = false; });

const input = {
  orderId: 'op-1', tenantId: 't1', staff: { id: 's1', name: 'الفوز', branchId: 'b1' }, customer: { id: 'c1', name: 'محمد' },
  inventoryStrategy: 'centralized', statusKey: 'new', legacyStatus: 'pending', items: [{ fabric: 'custom', price: 150, quantity: 1 }],
  totals: { itemsTotal: 150, discount: 0, subtotal: 130.43, vat: 19.57, total: 150, taxRate: 15, offerDiscount: 0 },
  paidAmount: 0, paymentMethod: 'cash', confirmShortage: async () => true,
} as any;

describe('«مبروك» after saving an order', () => {
  it('saved: the first order, the tenth and the hundredth are asked, with the order to open', async () => {
    await createTailoringOrder(input);
    expect(celebrate).toHaveBeenCalledWith(['first_order', 'orders_10', 'orders_100'], { orderId: 'o1' });
  });

  it('saved with a deposit: the first payment too (one card, the order\'s)', async () => {
    await createTailoringOrder({ ...input, paidAmount: 50 });
    expect(celebrate).toHaveBeenCalledWith(['first_order', 'orders_10', 'orders_100', 'first_payment'], { orderId: 'o1' });
  });

  it('the deposit was not recorded (no open shift): no first payment', async () => {
    server.depositSkipped = true;
    await createTailoringOrder({ ...input, paidAmount: 50 });
    expect(celebrate).toHaveBeenCalledWith(['first_order', 'orders_10', 'orders_100'], { orderId: 'o1' });
  });

  it('the save failed: nothing', async () => {
    server.answer = 'error';
    await expect(createTailoringOrder(input)).rejects.toBeTruthy();
    expect(celebrate).not.toHaveBeenCalled();
  });

  it('kept offline: nothing yet', async () => {
    server.answer = 'offline';
    await createTailoringOrder(input);
    expect(celebrate).not.toHaveBeenCalled();
  });
});
