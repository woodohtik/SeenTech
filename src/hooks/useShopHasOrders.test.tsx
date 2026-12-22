// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, useNavigate } from 'react-router-dom';

const counts: Record<string, number> = {};
const calls: string[] = [];
vi.mock('../lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_col: string, tenantId: string) => ({
          limit: async () => {
            calls.push(tenantId);
            return { count: counts[tenantId] ?? 0, error: null };
          },
        }),
      }),
    }),
  },
}));
vi.mock('./useRealtimeSync', () => ({ useRealtimeSync: () => {} }));

import { useShopHasOrders, forgetShopOrders } from './useShopHasOrders';

const wrapper = ({ children }: { children: React.ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

describe('useShopHasOrders (seen-trial-skip-setup-task.md, phase 4)', () => {
  beforeEach(() => {
    calls.length = 0;
    for (const k of Object.keys(counts)) delete counts[k];
    forgetShopOrders();
  });

  it('is false for a shop without orders, true with one', async () => {
    counts.t1 = 0;
    counts.t2 = 3;
    const a = renderHook(() => useShopHasOrders('t1'), { wrapper });
    const b = renderHook(() => useShopHasOrders('t2'), { wrapper });
    await waitFor(() => expect(b.result.current).toBe(true));
    expect(a.result.current).toBe(false);
  });

  it('once true it is kept in memory: no second request', async () => {
    counts.t3 = 1;
    const first = renderHook(() => useShopHasOrders('t3'), { wrapper });
    await waitFor(() => expect(first.result.current).toBe(true));
    const before = calls.filter((c) => c === 't3').length;
    const second = renderHook(() => useShopHasOrders('t3'), { wrapper });
    expect(second.result.current).toBe(true);
    expect(calls.filter((c) => c === 't3').length).toBe(before);
  });

  it('asks again on the next page while still false: the first order shows without a reload', async () => {
    counts.t4 = 0;
    const { result } = renderHook(() => ({ has: useShopHasOrders('t4'), go: useNavigate() }), { wrapper });
    await waitFor(() => expect(calls).toContain('t4'));
    expect(result.current.has).toBe(false);
    counts.t4 = 1; // the order is saved
    result.current.go('/orders/123');
    await waitFor(() => expect(result.current.has).toBe(true));
  });

  it('no shop: false, nothing asked', () => {
    const { result } = renderHook(() => useShopHasOrders(null), { wrapper });
    expect(result.current).toBe(false);
    expect(calls).toEqual([]);
  });
});
