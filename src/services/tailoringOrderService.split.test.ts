import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-split-payment-task.md, phase 2 (c): a new order's deposit in parts goes to create_tailoring_order as
// payment_parts (each with its history line), and stays in the payload when the order waits offline.
const calls: Array<{ name: string; args: any }> = [];
const net = vi.hoisted(() => ({ down: false }));
vi.mock('../lib/supabase/client', () => ({
  supabase: {
    rpc: (name: string, args: any) => ({ abortSignal: async () => {
      calls.push({ name, args });
      if (net.down) throw new Error('offline');
      return { data: { order: { id: 'o1', order_number: 167 }, deposit_skipped: false }, error: null, status: 200 };
    } }),
    from: () => ({ insert: async () => ({}) }),
  },
}));
const enqueue = vi.fn();
vi.mock('../lib/offline/outbox', () => ({ isNetworkFailure: () => net.down, enqueueTailoringOrder: (...a: unknown[]) => enqueue(...a), SALE_TIMEOUT_MS: 15000 }));
vi.mock('./inventoryService', () => ({ checkStockAvailability: async () => ({ available: true, missingItems: [] }) }));
vi.mock('../lib/offline/connectivity', () => ({ checkConnectivityNow: async () => true }));
vi.mock('../utils/orderNotify', () => ({ notifyNewOrderForStaff: vi.fn() }));
vi.mock('./analyticsService', () => ({ analytics: { track: vi.fn() }, AnalyticsEvent: {} }));
vi.mock('../utils/notificationText', () => ({ notificationRecord: () => ({}) }));
vi.mock('i18next', () => ({ default: { t: (k: string, o?: Record<string, unknown>) => (k === 'orders.split.part_note' ? `${o?.note} (${o?.method} ${o?.amount})` : k) } }));

import { createTailoringOrder } from './tailoringOrderService';

beforeEach(() => { calls.length = 0; enqueue.mockReset(); net.down = false; });

const input = {
  orderId: 'op-1', tenantId: 't1', staff: { id: 's1', name: 'الفوز', branchId: 'b1' }, customer: { id: 'c1', name: 'محمد' },
  inventoryStrategy: 'centralized', statusKey: 'new', legacyStatus: 'pending', items: [{ fabric: 'custom', price: 575, quantity: 1 }],
  totals: { itemsTotal: 575, discount: 0, subtotal: 500, vat: 75, total: 575, taxRate: 15, offerDiscount: 0 },
  paidAmount: 575, paymentMethod: 'network', confirmShortage: async () => true,
} as any;
const parts = [{ method: 'cash', amount: 200 }, { method: 'network', amount: 375 }];

describe('a new order paid 200 cash + 375 network', () => {
  it('sends both parts, each with its history line', async () => {
    await createTailoringOrder({ ...input, paymentParts: parts });
    const order = calls.find((c) => c.name === 'create_tailoring_order')!.args.p_order;
    expect(order.paid_amount).toBe(575);
    expect(order.payment_method).toBe('network');
    expect(order.payment_parts).toEqual([
      { method: 'cash', amount: 200, note: 'orders.deposit_note (common.payment_methods.cash 200.00)' },
      { method: 'network', amount: 375, note: 'orders.deposit_note (common.payment_methods.network 375.00)' },
    ]);
  });

  // seen-order-invoice-note-task.md: the note on the invoice goes with the order, apart from the operator's notes.
  it('the note on the invoice is sent as invoice_note, the operator\'s notes as notes', async () => {
    await createTailoringOrder({ ...input, notes: 'الكبك مزدوج', invoiceNote: 'الاستلام بعد العيد' });
    const order = calls.find((c) => c.name === 'create_tailoring_order')!.args.p_order;
    expect(order.notes).toBe('الكبك مزدوج');
    expect(order.invoice_note).toBe('الاستلام بعد العيد');
    await createTailoringOrder({ ...input, orderId: 'op-2' });
    expect(calls.filter((c) => c.name === 'create_tailoring_order')[1].args.p_order.invoice_note).toBe('');
  });

  it('one way: no payment_parts, as before', async () => {
    await createTailoringOrder({ ...input, paymentMethod: 'cash' });
    expect(calls.find((c) => c.name === 'create_tailoring_order')!.args.p_order).not.toHaveProperty('payment_parts');
  });

  it('offline: the order waits in the queue with its parts', async () => {
    net.down = true;
    const result = await createTailoringOrder({ ...input, paymentParts: parts });
    expect(result.status).toBe('queued');
    const [, payload] = enqueue.mock.calls[0];
    expect(payload.p_order.payment_parts.map((p: any) => [p.method, p.amount])).toEqual([['cash', 200], ['network', 375]]);
  });

  // seen-order-invoice-note-task.md: saved with no network, the receipt shown meanwhile carries the note too.
  it('offline: the stand-in order keeps the note on the invoice', async () => {
    net.down = true;
    const result = await createTailoringOrder({ ...input, invoiceNote: 'الاستلام بعد العيد' });
    expect(result.status).toBe('queued');
    expect((result as { order: Record<string, unknown> }).order.invoice_note).toBe('الاستلام بعد العيد');
    expect(enqueue.mock.calls[0][1].p_order.invoice_note).toBe('الاستلام بعد العيد');
  });

  // seen-order-measure-inline-task.md, phase 2 (ه-4): the measurements are in the queue, so the order goes behind them.
  it('its measurements queued: the order is queued too, not sent ahead of them', async () => {
    const result = await createTailoringOrder({ ...input, queueOnly: true });
    expect(result.status).toBe('queued');
    expect(calls.filter((c) => c.name === 'create_tailoring_order')).toHaveLength(0);
    expect(enqueue).toHaveBeenCalledTimes(1);
  });
});
