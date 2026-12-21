// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';

// seen-order-speed-number-fields-task.md, phase 4: «الطلبات» read every customer of the shop, every column,
// on each open. It reads the customers of the orders it shows, with the columns it uses, once each.
const reads: Array<{ cols: string; ids: string[] }> = [];
let failNext = false;
let hold: Promise<void> | null = null;
function from() {
  const q: any = { cols: '', ids: [] as string[] };
  q.select = (c: string) => { q.cols = c; return q; };
  q.eq = () => q;
  q.in = (_col: string, ids: string[]) => { q.ids = ids; return q; };
  q.then = (res: any) => {
    reads.push({ cols: q.cols, ids: q.ids });
    if (failNext) { failNext = false; return Promise.resolve({ data: null, error: { message: 'offline' } }).then(res); }
    return (hold ?? Promise.resolve()).then(() => ({ data: q.ids.map((id: string) => ({ id, name: `n-${id}`, phone: `05${id}`, measurements: { chest: 1 }, tenant_id: 't1' })), error: null })).then(res);
  };
  return q;
}
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: () => from() } }));
let device: any[] = [];
vi.mock('../../lib/offline/cacheSync', () => ({ getCachedCustomers: async () => device }));

import { ORDER_CUSTOMER_COLUMNS, useOrderCustomers } from './useOrderCustomers';

const orders = (...ids: Array<string | undefined>) => ids.map((customerId, i) => ({ id: `o${i}`, customerId }) as any);

beforeEach(() => { reads.length = 0; device = []; failNext = false; hold = null; });
afterEach(cleanup);

describe('the customers of the orders shown', () => {
  it('reads only those customers, with the columns the page uses', async () => {
    const { result } = renderHook(() => useOrderCustomers('t1', orders('c1', 'c2', 'c1', undefined)));
    await waitFor(() => expect(result.current).toHaveLength(2));
    expect(reads).toEqual([{ cols: ORDER_CUSTOMER_COLUMNS, ids: ['c1', 'c2'] }]);
    expect(ORDER_CUSTOMER_COLUMNS).not.toContain('*');
    expect(result.current.find((c) => c.id === 'c1')).toMatchObject({ name: 'n-c1', phone: '05c1', measurements: { chest: 1 } });
  });

  it('no orders, no read', async () => {
    renderHook(() => useOrderCustomers('t1', []));
    await new Promise((r) => setTimeout(r, 10));
    expect(reads).toEqual([]);
  });

  it('a customer is read once: a new order reads only its new customer', async () => {
    const { result, rerender } = renderHook(({ o }) => useOrderCustomers('t1', o), { initialProps: { o: orders('c1') } });
    await waitFor(() => expect(result.current).toHaveLength(1));
    rerender({ o: orders('c1', 'c3') });
    await waitFor(() => expect(result.current).toHaveLength(2));
    expect(reads.map((r) => r.ids)).toEqual([['c1'], ['c3']]);
    rerender({ o: orders('c3', 'c1') });
    await new Promise((r) => setTimeout(r, 10));
    expect(reads).toHaveLength(2);
  });

  it('many customers are read in parts of 150 (a URL has a limit)', async () => {
    const ids = Array.from({ length: 320 }, (_, i) => `c${i}`);
    const { result } = renderHook(() => useOrderCustomers('t1', orders(...ids)));
    await waitFor(() => expect(result.current).toHaveLength(320));
    expect(reads.map((r) => r.ids.length)).toEqual([150, 150, 20]);
  });

  it('the list changes while a read is on its way: what it brings is still shown', async () => {
    let arrive = () => {};
    hold = new Promise<void>((r) => { arrive = r; });
    const { result, rerender } = renderHook(({ o }) => useOrderCustomers('t1', o), { initialProps: { o: orders('c1', 'c2') } });
    await waitFor(() => expect(reads).toHaveLength(1));
    rerender({ o: orders('c2') }); // no new customer, so no second read to bring the page up to date
    arrive();
    await waitFor(() => expect(result.current.map((c) => c.phone)).toEqual(['05c2']));
  });

  it('a failed read (no connection) falls back to the customers on the device', async () => {
    failNext = true;
    device = [{ id: 'c1', name: 'على الجهاز', phone: '0500', measurements: {} }, { id: 'c9', name: 'غيره', phone: '0599' }];
    const { result } = renderHook(() => useOrderCustomers('t1', orders('c1')));
    await waitFor(() => expect(result.current).toHaveLength(1));
    expect(result.current[0]).toMatchObject({ id: 'c1', name: 'على الجهاز' });
  });
});

it('the orders page has no read of every customer', () => {
  const src = readFileSync('src/components/Orders.tsx', 'utf8');
  expect(src).not.toMatch(/from\('customers'\)/);
  expect(src).toContain('useOrderCustomers(');
});
