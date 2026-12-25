import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-split-payment-task.md, phase 2 (c): a deposit in parts left out for want of an open shift is kept in parts,
// and «افتح الوردية وسجّل العربون» records both in one step (record_order_payment_split).
const rpc = vi.fn();
vi.mock('../../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('../../../services/tailoringOrderService', () => ({ SHIFT_CASH_CHANGED_EVENT: 'shift-cash' }));
vi.mock('i18next', () => ({ default: { t: (k: string, o?: Record<string, unknown>) => (k === 'orders.split.part_note' ? `${o?.note} (${o?.method} ${o?.amount})` : k) } }));

const celebrate = vi.fn(async (..._a: unknown[]) => null);
vi.mock('../../celebrate/celebrate', () => ({ celebrate: (...a: unknown[]) => celebrate(...a) }));

import { recordSkippedDeposit, skippedDeposit } from './recordSkippedDeposit';

beforeEach(() => { celebrate.mockClear(); rpc.mockReset(); rpc.mockResolvedValue({ data: { paid_amount: 300, remaining_amount: 275 }, error: null }); });

describe('a deposit of 100 cash + 200 network left out', () => {
  it('is kept in parts, its way the larger part\'s', () => {
    const left = skippedDeposit(300, 0, false, 'split', 100)!;
    expect(left.amount).toBe(300);
    expect(left.method).toBe('network');
    expect(left.parts).toEqual([{ method: 'cash', amount: 100 }, { method: 'network', amount: 200 }]);
  });

  it('one way, or a part of zero: no parts, as before', () => {
    expect(skippedDeposit(300, 0, false, 'network')!.parts).toBeUndefined();
    expect(skippedDeposit(300, 0, false, 'split', 300)).toMatchObject({ method: 'cash', parts: undefined });
  });

  it('recorded later: both parts in one call, each with its history line', async () => {
    const left = skippedDeposit(300, 0, true, 'split', 100)!;
    const r = await recordSkippedDeposit('o1', left, 'S1', 'عربون');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('record_order_payment_split', {
      p_operation_id: left.operationId, p_order_id: 'o1', p_shift_id: 'S1',
      p_parts: [
        { method: 'cash', amount: 100, note: 'عربون (common.payment_methods.cash 100.00)' },
        { method: 'network', amount: 200, note: 'عربون (common.payment_methods.network 200.00)' },
      ],
    });
    expect(r).toEqual({ paidAmount: 300, remainingAmount: 275 });
  });

  it('one way: record_order_payment, as before', async () => {
    const left = skippedDeposit(300, 0, true, 'cash')!;
    await recordSkippedDeposit('o1', left, 'S1', 'عربون');
    expect(rpc).toHaveBeenCalledWith('record_order_payment', expect.objectContaining({ p_amount: 300, p_method: 'cash', p_notes: 'عربون' }));
  });
});

// seen-first-time-celebrations-task.md, phase 2.
describe('«افتح الوردية وسجّل العربون»: the first payment', () => {
  it('recorded: asked; refused: not', async () => {
    const left = skippedDeposit(300, 0, false, 'cash', 0)!;
    await recordSkippedDeposit('o-1', left, 's-1', 'note');
    expect(celebrate).toHaveBeenCalledWith('first_payment');
    celebrate.mockClear();
    rpc.mockResolvedValue({ data: null, error: { message: 'no' } });
    await expect(recordSkippedDeposit('o-1', left, 's-1', 'note')).rejects.toBeTruthy();
    expect(celebrate).not.toHaveBeenCalled();
  });
});
