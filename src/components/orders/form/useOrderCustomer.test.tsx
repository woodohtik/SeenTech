// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

// seen-order-speed-number-fields-task.md, phase 1 (c): the order page reads no customer list.
// The customer chosen in the field shows at once (the list's row), and their measurements are
// read alone behind it; a customer named by the address is read alone; offline, from the device.
const reads: string[] = [];
let server: Record<string, any> = {};
let failing = false;
let hold: Promise<void> = Promise.resolve();
vi.mock('../../../lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const q: any = { filters: {} as Record<string, string> };
      q.select = (cols: string) => { reads.push(`${table}:${cols}`); return q; };
      q.eq = (col: string, v: string) => { q.filters[col] = v; return q; };
      q.maybeSingle = async () => { await hold; return failing ? { data: null, error: { message: 'Failed to fetch' } }  : { data: server[q.filters.id] ?? null, error: null }; };
      q.then = (ok: any) => ok({ data: Object.values(server), error: null });
      return q;
    },
  },
}));
let device: any[] = [];
vi.mock('../../../lib/offline/cacheSync', () => ({ getCachedCustomers: async () => device }));

import { useOrderCustomer } from './useOrderCustomer';

const C1 = { id: 'c1', name: 'سعد', phone: '0551110001', company_name: null, measurements: { length: 58 } };
beforeEach(() => { reads.length = 0; server = { c1: C1 }; device = []; failing = false; hold = Promise.resolve(); });
afterEach(cleanup);

describe('the order\'s customer', () => {
  it('chosen from the list: the card at once, the measurements read alone behind it', async () => {
    let resolve!: () => void;
    hold = new Promise<void>((r) => { resolve = r; });
    const { result, rerender } = renderHook(({ id }) => useOrderCustomer('T1', id), { initialProps: { id: '' } });
    act(() => { result.current.remember({ id: 'c1', name: 'سعد', phone: '0551110001', companyName: null }); });
    rerender({ id: 'c1' });
    expect(result.current.customer?.name).toBe('سعد');
    expect(result.current.measured).toBe(false);
    expect(result.current.looking).toBe(false);
    await act(async () => { resolve(); });
    await waitFor(() => expect(result.current.measured).toBe(true));
    expect(result.current.customer?.measurements).toEqual({ length: 58 });
    expect(reads).toEqual(['customers:id, name, phone, measurements, company_name']);
  });

  it('a new customer\'s row has its measurements: nothing more is read', async () => {
    const { result, rerender } = renderHook(({ id }) => useOrderCustomer('T1', id), { initialProps: { id: '' } });
    act(() => { result.current.remember({ id: 'c9', name: 'جديد', phone: '0551110009', companyName: null, measurements: {} }); });
    rerender({ id: 'c9' });
    expect(result.current.measured).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(reads).toEqual([]);
  });

  it('named by the address: read alone, «looking» until then', async () => {
    const { result } = renderHook(() => useOrderCustomer('T1', 'c1'));
    expect(result.current.looking).toBe(true);
    await waitFor(() => expect(result.current.customer?.name).toBe('سعد'));
    expect(result.current.looking).toBe(false);
    expect(result.current.measured).toBe(true);
  });

  it('offline: the device\'s customer', async () => {
    failing = true;
    device = [{ id: 'c1', name: 'سعد من الجهاز', phone: '0551110001', companyName: null, measurements: { length: 57 } }];
    const { result } = renderHook(() => useOrderCustomer('T1', 'c1'));
    await waitFor(() => expect(result.current.customer?.name).toBe('سعد من الجهاز'));
    expect(result.current.customer?.measurements).toEqual({ length: 57 });
  });

  it('nobody by that id: not looking any more, no card', async () => {
    const { result } = renderHook(() => useOrderCustomer('T1', 'nobody'));
    await waitFor(() => expect(result.current.looking).toBe(false));
    expect(result.current.customer).toBeUndefined();
  });

  it('saving waits for the measurements', async () => {
    const { result, rerender } = renderHook(({ id }) => useOrderCustomer('T1', id), { initialProps: { id: '' } });
    act(() => { result.current.remember({ id: 'c1', name: 'سعد', phone: '0551110001', companyName: null }); });
    rerender({ id: 'c1' });
    let full: any;
    await act(async () => { full = await result.current.measuredCustomer(); });
    expect(full?.measurements).toEqual({ length: 58 });
  });

  it('measurements saved on a piece\'s page are kept', async () => {
    const { result } = renderHook(() => useOrderCustomer('T1', 'c1'));
    await waitFor(() => expect(result.current.measured).toBe(true));
    act(() => { result.current.setMeasurements('c1', { length: 60 }); });
    expect(result.current.customer?.measurements).toEqual({ length: 60 });
  });

  it('no list of all the customers is read', async () => {
    renderHook(() => useOrderCustomer('T1', ''));
    await new Promise((r) => setTimeout(r, 20));
    expect(reads).toEqual([]);
  });
});
