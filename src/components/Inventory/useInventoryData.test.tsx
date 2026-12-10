// @vitest-environment jsdom
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-split-large-files-task.md, wave D: what the inventory screen loads,
// pinned for the move out of InventoryManager.tsx -- the same three tables,
// filtered by the shop, the same realtime channels, and the same mapping.

const calls = vi.hoisted(() => ({ from: [] as string[], eq: [] as unknown[][], channels: [] as string[], removed: 0, realtime: null as null | ((p: any) => void) }));
const rows = vi.hoisted(() => ({
  inventory_items: [{ id: 'i1', name: 'قطن', description: null, min_threshold: 2, price_per_unit: 30, wholesale_price: null, is_service: false, images: [{ url: 'a.png' }], show_in_pos: null, base_unit: 'meter', conversion_rate: 1 }],
  branches: [{ id: 'b1', name: 'الفرع' }],
  branch_inventory: [{ id: 'bi1', branch_id: 'b1', item_id: 'i1', quantity: 7, tenant_id: 't1', updated_at: 'x' }],
} as Record<string, any[]>));
vi.mock('../../lib/supabase/client', () => {
  const channel = (name: string) => {
    calls.channels.push(name);
    const ch: any = { on: () => ch, subscribe: () => ch };
    return ch;
  };
  return {
    supabase: {
      from: (table: string) => {
        calls.from.push(table);
        return { select: () => ({ eq: (...a: unknown[]) => { calls.eq.push([table, ...a]); return Promise.resolve({ data: rows[table], error: null }); } }) };
      },
      channel,
      removeChannel: () => { calls.removed += 1; },
    },
  };
});
vi.mock('../../lib/offline/cacheSync', () => ({ getCachedInventory: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../hooks/useRealtimeSync', () => ({ useRealtimeSync: (_t: string, _tenant: string, cb: (p: any) => void) => { calls.realtime = cb; } }));

import { useInventoryData } from './useInventoryData';

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  const toastWarning = vi.fn();
  const hook = renderHook(() => useInventoryData({ tenantId: 't1', refreshCounter: 0, queryClient, toastWarning, t: (k: string) => k }), { wrapper });
  return { ...hook, queryClient };
}

beforeEach(() => {
  calls.from = []; calls.eq = []; calls.channels = []; calls.removed = 0; calls.realtime = null;
});

describe('useInventoryData', () => {
  it('loads the products, the branches and the branch stock of this shop only', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.branches).toHaveLength(1));
    await waitFor(() => expect(Object.keys(result.current.branchStock)).toHaveLength(1));
    expect([...calls.from].sort()).toEqual(['branch_inventory', 'branches', 'inventory_items']);
    for (const e of calls.eq) expect(e.slice(1)).toEqual(['tenant_id', 't1']);
    expect(result.current.inventoryQueryKey).toEqual(['inventory_items', 't1', 0]);
  });

  it('maps a product row as the screen reads it', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.items[0]).toMatchObject({
      id: 'i1', minThreshold: 2, pricePerUnit: 30, wholesalePrice: 0, isService: false,
      mainImage: 'a.png', showInPos: true, taxType: 'exclusive', costPrice: 0, baseUnit: 'meter',
    });
  });

  it('branch stock is grouped by product', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.branchStock.i1).toBeDefined());
    expect(result.current.branchStock.i1).toEqual([{ id: 'bi1', branchId: 'b1', itemId: 'i1', quantity: 7, tenantId: 't1', updatedAt: 'x' }]);
  });

  it('listens on the same channels and lets them go on unmount', async () => {
    const { result, unmount } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(calls.channels).toEqual(['branches-changes', 'branch-inventory-changes']);
    unmount();
    expect(calls.removed).toBe(2);
  });

  it('a realtime insert, update and delete patch the products in place', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    act(() => calls.realtime!({ eventType: 'INSERT', new: { id: 'i2', name: 'كتان', description: null } }));
    await waitFor(() => expect(result.current.items.map((i: any) => i.id)).toEqual(['i2', 'i1']));
    act(() => calls.realtime!({ eventType: 'UPDATE', new: { id: 'i1', name: 'قطن ٢', description: null } }));
    await waitFor(() => expect(result.current.items.find((i: any) => i.id === 'i1')?.name).toBe('قطن ٢'));
    act(() => calls.realtime!({ eventType: 'DELETE', old: { id: 'i2' } }));
    await waitFor(() => expect(result.current.items.map((i: any) => i.id)).toEqual(['i1']));
  });
});
