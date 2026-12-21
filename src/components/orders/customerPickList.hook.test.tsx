// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

// seen-order-speed-number-fields-task.md, phase 1 (b): «طلب جديد»'s customers in one read
// (order_customer_pick), shown at once from the last list, the device's list while the first
// one comes, the old rows kept while a search comes, and the memory forgotten after a change.
type Row = { id: string; name: string; phone: string; company_name: string | null; created_at: string; last_order_at: string | null };
const row = (id: string, name: string, last: string | null = null): Row => ({ id, name, phone: `05000000${id.padStart(2, '0')}`, company_name: null, created_at: '2026-12-01T10:00:00Z', last_order_at: last });
let answer: (args: any) => Promise<{ data: Row[] | null; error: any }> = async () => ({ data: [], error: null });
const rpc = vi.fn((name: string, args: any) => (name === 'order_customer_pick' ? answer(args) : Promise.resolve({ data: null, error: null })));
const from = vi.fn(() => { throw new Error('the list reads no table'); });
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (n: string, a: any) => rpc(n, a), from: () => from() } }));
let device: any[] = [];
vi.mock('../../lib/offline/cacheSync', () => ({ getCachedCustomers: async () => device, getCachedOrders: async () => [] }));

import { forgetPickList, useOrderCustomerPick, warmPickList } from './customerPickList';

const pending = () => { let done!: (v: { data: Row[]; error: null }) => void; const p = new Promise<{ data: Row[]; error: null }>((r) => { done = r; }); return { p, done: (rows: Row[]) => done({ data: rows, error: null }) }; };

beforeEach(() => { forgetPickList(); device = []; rpc.mockClear(); from.mockClear(); answer = async () => ({ data: [], error: null }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the customers of a new order', () => {
  it('one read: order_customer_pick, and no table', async () => {
    answer = async () => ({ data: [row('1', 'سعد', '2026-12-10T10:00:00Z'), row('2', 'فهد')], error: null });
    const { result } = renderHook(() => useOrderCustomerPick('T1', ''));
    await waitFor(() => expect(result.current.rows.map((r) => r.name)).toEqual(['سعد', 'فهد']));
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('order_customer_pick', { p_phone: null, p_term: null, p_limit: 20 });
    expect(from).not.toHaveBeenCalled();
    expect(result.current.rows[0].lastOrderAt).toBe('2026-12-10T10:00:00Z');
    expect(result.current.rows[1].lastOrderAt).toBeNull();
  });

  it('a search sends the cleaned name, or the mobile\'s digits', async () => {
    renderHook(({ q }) => useOrderCustomerPick('T1', q), { initialProps: { q: 'فهد (الدوسري)' } });
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('order_customer_pick', { p_phone: null, p_term: 'فهد الدوسري', p_limit: 20 }));
    rpc.mockClear();
    renderHook(() => useOrderCustomerPick('T1', '+966 55 123 4567'));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('order_customer_pick', { p_phone: '551234567', p_term: null, p_limit: 20 }));
  });

  it('the second opening shows the last list at once, and reads it again behind', async () => {
    answer = async () => ({ data: [row('1', 'سعد')], error: null });
    const first = renderHook(() => useOrderCustomerPick('T1', ''));
    await waitFor(() => expect(first.result.current.rows).toHaveLength(1));
    first.unmount();
    const later = pending();
    answer = () => later.p;
    const { result } = renderHook(() => useOrderCustomerPick('T1', ''));
    expect(result.current.rows.map((r) => r.name)).toEqual(['سعد']);
    expect(result.current.loading).toBe(false);
    await act(async () => { later.done([row('3', 'ناصر'), row('1', 'سعد')]); });
    await waitFor(() => expect(result.current.rows.map((r) => r.name)).toEqual(['ناصر', 'سعد']));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('the first opening shows the device\'s list until the server answers', async () => {
    device = [{ id: '9', name: 'من الجهاز', phone: '0500000009', createdAt: '2026-12-01T10:00:00Z' }];
    const later = pending();
    answer = () => later.p;
    const { result } = renderHook(() => useOrderCustomerPick('T1', ''));
    await waitFor(() => expect(result.current.rows.map((r) => r.name)).toEqual(['من الجهاز']));
    expect(result.current.loading).toBe(false);
    expect(result.current.offline).toBe(false);
    await act(async () => { later.done([row('1', 'سعد')]); });
    await waitFor(() => expect(result.current.rows.map((r) => r.name)).toEqual(['سعد']));
  });

  it('«جاري التحميل» only when there is nothing to show', async () => {
    const later = pending();
    answer = () => later.p;
    const { result } = renderHook(() => useOrderCustomerPick('T1', ''));
    expect(result.current.loading).toBe(true);
    await act(async () => { later.done([row('1', 'سعد')]); });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toHaveLength(1);
  });

  it('while a search comes, the rows shown stay; 200ms after the last key', async () => {
    answer = async () => ({ data: [row('1', 'سعد'), row('2', 'فهد')], error: null });
    const { result, rerender } = renderHook(({ q }) => useOrderCustomerPick('T1', q), { initialProps: { q: '' } });
    await waitFor(() => expect(result.current.rows).toHaveLength(2));
    vi.useFakeTimers();
    const later = pending();
    answer = () => later.p;
    rpc.mockClear();
    rerender({ q: 'فه' });
    expect(result.current.rows).toHaveLength(2);
    expect(result.current.loading).toBe(false);
    await act(async () => { vi.advanceTimersByTime(199); });
    expect(rpc).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(result.current.rows).toHaveLength(2);
    await act(async () => { later.done([row('2', 'فهد')]); });
    expect(result.current.rows.map((r) => r.name)).toEqual(['فهد']);
  });

  it('an answer that comes after a newer one is not shown', async () => {
    const slow = pending(); const fast = pending();
    answer = (a) => (a.p_term === 'س' ? slow.p : fast.p);
    const { result, rerender } = renderHook(({ q }) => useOrderCustomerPick('T1', q), { initialProps: { q: 'س' } });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    rerender({ q: 'سع' });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    await act(async () => { fast.done([row('1', 'سعد')]); });
    await act(async () => { slow.done([row('5', 'سلمان')]); });
    expect(result.current.rows.map((r) => r.name)).toEqual(['سعد']);
  });

  it('no connection: the device\'s list, said so', async () => {
    device = [{ id: '9', name: 'من الجهاز', phone: '0500000009', createdAt: '2026-12-01T10:00:00Z' }];
    answer = async () => { throw new Error('offline'); };
    const { result } = renderHook(() => useOrderCustomerPick('T1', ''));
    await waitFor(() => expect(result.current.offline).toBe(true));
    expect(result.current.rows.map((r) => r.name)).toEqual(['من الجهاز']);
  });

  it('warming fills the memory: the page opens with the list', async () => {
    answer = async () => ({ data: [row('1', 'سعد')], error: null });
    await warmPickList('T1');
    const later = pending();
    answer = () => later.p;
    const { result } = renderHook(() => useOrderCustomerPick('T1', ''));
    expect(result.current.rows.map((r) => r.name)).toEqual(['سعد']);
  });

  it('a new customer or a saved order forgets the list: the next opening does not show the old one', async () => {
    answer = async () => ({ data: [row('1', 'سعد')], error: null });
    await warmPickList('T1');
    forgetPickList('T1');
    const later = pending();
    answer = () => later.p;
    const { result } = renderHook(() => useOrderCustomerPick('T1', ''));
    expect(result.current.rows).toEqual([]);
    expect(result.current.loading).toBe(true);
  });

  it('one shop\'s list is not another\'s', async () => {
    answer = async () => ({ data: [row('1', 'سعد')], error: null });
    await warmPickList('T1');
    const later = pending();
    answer = () => later.p;
    const { result } = renderHook(() => useOrderCustomerPick('T2', ''));
    expect(result.current.rows).toEqual([]);
  });
});
