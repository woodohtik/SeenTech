// @vitest-environment jsdom
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-split-large-files-task.md, wave D: what the customers screen loads,
// pinned for the move out of Customers.tsx -- the customers of this shop
// newest first, the balances/counts/purchases from its non-cancelled orders,
// and the two realtime channels.

const calls = vi.hoisted(() => ({ q: [] as string[], channels: [] as string[], removed: 0 }));
const rows = vi.hoisted(() => ({
  customers: [{ id: 'c1', name: 'خالد', phone: '0500000000', tenant_id: 't1', created_at: '2026-12-01' }],
  orders: [
    { customer_id: 'c1', remaining_amount: 50, total_amount: 200 },
    { customer_id: 'c1', remaining_amount: '25', total_amount: '100' },
    { customer_id: null, remaining_amount: 9, total_amount: 9 },
  ],
} as Record<string, any[]>));
vi.mock('../../lib/supabase/client', () => {
  const query = (table: string) => {
    const q: any = {
      select: (cols: string) => { calls.q.push(`${table}.select(${cols})`); return q; },
      eq: (c: string, v: unknown) => { calls.q.push(`${table}.eq(${c},${v})`); return q; },
      neq: (c: string, v: unknown) => { calls.q.push(`${table}.neq(${c},${v})`); return q; },
      order: (c: string, o: { ascending: boolean }) => { calls.q.push(`${table}.order(${c},${o.ascending})`); return q; },
      then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve({ data: rows[table], error: null }).then(res, rej),
    };
    return q;
  };
  const channel = (name: string) => {
    calls.channels.push(name);
    const ch: any = { on: () => ch, subscribe: () => ch };
    return ch;
  };
  return { supabase: { from: query, channel, removeChannel: () => { calls.removed += 1; } } };
});
vi.mock('../../lib/offline/cacheSync', () => ({ getCachedCustomers: vi.fn(() => Promise.resolve([])) }));

import { useCustomersData } from './useCustomersData';

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  return renderHook(() => useCustomersData({ tenantId: 't1', queryClient, toastWarning: vi.fn(), t: (k: string) => k }), { wrapper });
}

beforeEach(() => { calls.q = []; calls.channels = []; calls.removed = 0; });

describe('useCustomersData', () => {
  it('the shop\'s customers, newest first, mapped for the screen', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.customers).toHaveLength(1);
    expect(result.current.customers[0]).toMatchObject({ id: 'c1', name: 'خالد' });
    expect(calls.q).toEqual(expect.arrayContaining([
      'customers.select(*)', 'customers.eq(tenant_id,t1)', 'customers.order(created_at,false)',
    ]));
  });

  it('balances, order counts and purchases from the non-cancelled orders', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.customerOrderCounts.c1).toBe(2));
    expect(result.current.customerBalances).toEqual({ c1: 75 });
    expect(result.current.customerTotalPurchases).toEqual({ c1: 300 });
    expect(calls.q).toEqual(expect.arrayContaining([
      'orders.select(customer_id, remaining_amount, total_amount)', 'orders.eq(tenant_id,t1)', 'orders.neq(status,cancelled)',
    ]));
  });

  it('the same two channels, let go on unmount', async () => {
    const { result, unmount } = setup();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(calls.channels).toEqual(['customers-changes', 'customers-orders-changes']);
    unmount();
    expect(calls.removed).toBe(2);
  });
});
