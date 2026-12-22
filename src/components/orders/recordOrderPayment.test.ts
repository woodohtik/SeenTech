import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

const celebrate = vi.fn(async (..._a: unknown[]) => null);
vi.mock('../celebrate/celebrate', () => ({ celebrate: (...a: unknown[]) => celebrate(...a) }));

import { recordOrderPayment } from './recordOrderPayment';

const t = (k: string, o?: Record<string, unknown>) =>
  k === 'orders.split.part_note' ? `${o?.note} (${o?.method} ${o?.amount})` : k.replace('common.payment_methods.', '');
const base = { operationId: 'op-1', orderId: 'o-1', shiftId: 's-1', note: (m: string) => `paid by ${m}`, t };

beforeEach(() => { celebrate.mockClear(); rpc.mockReset(); rpc.mockResolvedValue({ data: { paid_amount: 575, remaining_amount: 0, completed: false }, error: null }); });

// seen-split-payment-task.md, phase 2 (d): «استكمال الدفع» and the customer's statement take a payment in parts.
describe('recordOrderPayment', () => {
  it('one way: record_order_payment, as before', async () => {
    const out = await recordOrderPayment({ ...base, amount: 375, method: 'network' });
    expect(rpc).toHaveBeenCalledWith('record_order_payment', {
      p_operation_id: 'op-1', p_order_id: 'o-1', p_amount: 375, p_method: 'network', p_shift_id: 's-1',
      p_notes: 'paid by network', p_complete_status: null, p_complete_status_key: null,
    });
    expect(out.parts).toEqual([{ method: 'network', amount: 375 }]);
  });

  it('cash + network: record_order_payment_split with both parts, each with its own history line', async () => {
    const out = await recordOrderPayment({ ...base, amount: 375, method: 'split', cash: 75, completeStatus: 'delivered', completeStatusKey: 'delivered' });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('record_order_payment_split', {
      p_operation_id: 'op-1', p_order_id: 'o-1', p_shift_id: 's-1',
      p_parts: [
        { method: 'cash', amount: 75, note: 'paid by split (cash 75.00)' },
        { method: 'network', amount: 300, note: 'paid by split (network 300.00)' },
      ],
      p_complete_status: 'delivered', p_complete_status_key: 'delivered',
    });
    expect(out.parts).toEqual([{ method: 'cash', amount: 75 }, { method: 'network', amount: 300 }]);
    expect(out.data.remaining_amount).toBe(0);
  });

  it('cash + network with a part of zero: an ordinary payment of the other way', async () => {
    await recordOrderPayment({ ...base, amount: 150, method: 'split', cash: 150 });
    expect(rpc).toHaveBeenCalledWith('record_order_payment', expect.objectContaining({ p_amount: 150, p_method: 'cash', p_notes: 'paid by cash' }));
    rpc.mockClear();
    await recordOrderPayment({ ...base, amount: 150, method: 'split', cash: 0 });
    expect(rpc).toHaveBeenCalledWith('record_order_payment', expect.objectContaining({ p_amount: 150, p_method: 'network' }));
  });

  it('the database\'s refusal is thrown, nothing is reported paid', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23514', message: 'المبلغ أكبر من المتبقي' } });
    await expect(recordOrderPayment({ ...base, amount: 600, method: 'split', cash: 500 })).rejects.toMatchObject({ code: '23514' });
  });
});

// seen-first-time-celebrations-task.md, phase 2: «مبروك» after the payment is recorded, never after a refusal.
describe('recordOrderPayment: the first payment', () => {
  it('recorded: the first payment is asked', async () => {
    await recordOrderPayment({ ...base, amount: 100, method: 'cash' });
    expect(celebrate).toHaveBeenCalledWith(['first_payment']);
  });

  it('delivered with the last riyal: the first delivery too', async () => {
    await recordOrderPayment({ ...base, amount: 100, method: 'split', cash: 40, completeStatus: 'delivered', completeStatusKey: 'delivered' });
    expect(celebrate).toHaveBeenCalledWith(['first_payment', 'first_delivery']);
  });

  it('refused: nothing', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'no shift' } });
    await expect(recordOrderPayment({ ...base, amount: 100, method: 'cash' })).rejects.toBeTruthy();
    expect(celebrate).not.toHaveBeenCalled();
  });
});
