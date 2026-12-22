import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-first-time-celebrations-task.md, phase 2: a debt paid is a payment; «مبروك» if it is the shop's first.
const rpc = vi.fn();
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
const celebrate = vi.fn(async (..._a: unknown[]) => null);
vi.mock('../celebrate/celebrate', () => ({ celebrate: (...a: unknown[]) => celebrate(...a) }));

import { payDebtOrder } from './debtSettle';

beforeEach(() => { rpc.mockReset(); celebrate.mockClear(); });

describe('payDebtOrder: the first payment', () => {
  it('recorded: asked', async () => {
    rpc.mockResolvedValue({ data: { paid_amount: 100, remaining_amount: 0 }, error: null });
    await payDebtOrder('o-1', 100, 's-1');
    expect(celebrate).toHaveBeenCalledWith('first_payment');
  });

  it('refused: not', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'no' } });
    await expect(payDebtOrder('o-1', 100, 's-1')).rejects.toBeTruthy();
    expect(celebrate).not.toHaveBeenCalled();
  });
});
