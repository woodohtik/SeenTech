// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const eq = vi.fn();
const order = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select: () => ({ order }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: (...a: unknown[]) => (from as any)(...a) } }));

import { useOrderPayments } from './useOrderPayments';

afterEach(() => { eq.mockReset(); order.mockClear(); from.mockClear(); });

// seen-full-live-test-2026-12-13-task.md, م1: the invoice reads the order's own payments.
describe('the order\'s payments, for the invoice', () => {
  it('an order: its payments by order id', async () => {
    eq.mockResolvedValue({ data: [{ method: 'cash', amount: 50 }, { method: 'network', amount: 100 }], error: null });
    const { result } = renderHook(() => useOrderPayments({ id: 'inv-1', orderId: 'ord-1' }));
    await waitFor(() => expect(result.current).toHaveLength(2));
    expect(from).toHaveBeenCalledWith('payments');
    expect(eq).toHaveBeenCalledWith('order_id', 'ord-1');
    // The staging trial: the rows come back in no set order; «نقدي 50 + شبكة 100» is said in the order paid.
    expect(order).toHaveBeenCalledWith('received_at');
  });
  it('a sale with no order: by the invoice id', async () => {
    eq.mockResolvedValue({ data: [{ method: 'cash', amount: 20 }], error: null });
    const { result } = renderHook(() => useOrderPayments({ id: 'inv-2' }));
    await waitFor(() => expect(result.current).toHaveLength(1));
    expect(eq).toHaveBeenCalledWith('invoice_id', 'inv-2');
  });
  it('payments already given: no read; a failed read: nothing, so the order\'s own way is said', async () => {
    const given = [{ method: 'cash', amount: 5 }];
    expect(renderHook(() => useOrderPayments({ id: 'x', payments: given })).result.current).toBe(given);
    expect(from).not.toHaveBeenCalled();
    eq.mockResolvedValue({ data: null, error: { message: 'denied' } });
    const { result } = renderHook(() => useOrderPayments({ id: 'inv-3', orderId: 'ord-3' }));
    await waitFor(() => expect(eq).toHaveBeenCalled());
    expect(result.current).toBeUndefined();
  });
});
