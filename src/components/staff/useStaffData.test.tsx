// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// seen-split-large-files-task.md, wave D: what the staff screen loads,
// pinned for the move out of Staff.tsx -- the staff without pin_hash, the
// roles (defaults overridden by the shop's own), the PINs through the
// admin-only server route, orders, branches, overrides, and the channels.

const calls = vi.hoisted(() => ({ q: [] as string[], rpc: [] as unknown[][], channels: [] as string[], removed: 0 }));
const rows = vi.hoisted(() => ({
  staff: [{ id: 's1', tenant_id: 't1', name: 'سالم', role: 'cashier', role_id: 'r1', branch_id: 'b1', must_change_pin: false, is_test: false, created_at: 'c', updated_at: 'u' },
          { id: 's2', tenant_id: 't1', name: 'فهد', role: 'tailor', role_id: null, branch_id: null, must_change_pin: true, is_test: true, created_at: 'c', updated_at: 'u' }],
  roles: [{ id: 'r1', role_key: 'senior_cashier', name: 'كاشير أول', tenant_id: 't1', permissions: {}, created_at: 'c', updated_at: 'u' }],
  orders: [{ id: 'o1', customer_id: 'c1', customer_name: 'خالد', total_amount: 10, assigned_to: 's1' }],
  branches: [{ id: 'b1', tenant_id: 't1', is_main: true, name: 'الرئيسي' }],
  user_permission_overrides: [{ staff_id: 's1', overrides: { 'orders.delete': true } }],
} as Record<string, any[]>));
vi.mock('../../lib/supabase/client', () => {
  const query = (table: string) => {
    const q: any = {
      select: (cols: string) => { calls.q.push(`${table}.select(${cols})`); return q; },
      eq: (c: string, v: unknown) => { calls.q.push(`${table}.eq(${c},${v})`); return q; },
      or: (f: string) => { calls.q.push(`${table}.or(${f})`); return q; },
      then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve({ data: rows[table], error: null }).then(res, rej),
    };
    return q;
  };
  const channel = (name: string) => {
    calls.channels.push(name);
    const ch: any = { on: () => ch, subscribe: () => ch };
    return ch;
  };
  return {
    supabase: {
      from: query,
      rpc: (name: string, args: unknown) => { calls.rpc.push([name, args]); return Promise.resolve({ data: ['s1'], error: null }); },
      channel,
      removeChannel: () => { calls.removed += 1; },
      auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }), refreshSession: vi.fn(async () => ({})) },
    },
  };
});

import { useStaffData } from './useStaffData';

function setters() {
  return { setStaff: vi.fn(), setOrders: vi.fn(), setRoles: vi.fn(), setBranches: vi.fn(), setLoading: vi.fn(), setOverrides: vi.fn(), setStaffPins: vi.fn() };
}
const fetchMock = vi.fn();

beforeEach(() => {
  calls.q = []; calls.rpc = []; calls.channels = []; calls.removed = 0;
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ status: 200, ok: true, json: async () => ({ pins: [{ id: 's1', pin: '1234' }, { id: 's2', pin: null, legacy: true }] }) });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('useStaffData', () => {
  it('the staff list never asks for pin_hash; roles map role_id to its key; a PIN is only marked', async () => {
    const s = setters();
    renderHook(() => useStaffData({ tenantId: 't1', ...s }));
    await waitFor(() => expect(s.setStaff).toHaveBeenCalled());
    const staffSelect = calls.q.find((x) => x.startsWith('staff.select('))!;
    expect(staffSelect).not.toMatch(/pin_hash|\*/);
    expect(calls.q).toContain('staff.eq(tenant_id,t1)');
    expect(calls.rpc).toContainEqual(['staff_ids_with_pin_set', { p_tenant_id: 't1' }]);
    const [list] = s.setStaff.mock.calls[0];
    expect(list[0]).toMatchObject({ id: 's1', role: 'senior_cashier', tenantId: 't1', branchId: 'b1', roleId: 'r1', pin: 'set', mustChangePin: false });
    expect(list[1]).toMatchObject({ id: 's2', role: 'tailor', pin: undefined, mustChangePin: true, isTest: true });
    expect(s.setLoading).toHaveBeenCalledWith(false);
  });

  it('roles: the shared ones and the shop\'s own, the shop\'s role kept as a merchant role', async () => {
    const s = setters();
    renderHook(() => useStaffData({ tenantId: 't1', ...s }));
    await waitFor(() => expect(s.setRoles).toHaveBeenCalled());
    expect(calls.q).toContain('roles.or(tenant_id.is.null,tenant_id.eq.t1)');
    const [roles] = s.setRoles.mock.calls[0];
    expect(roles.find((r: any) => r.roleKey === 'senior_cashier')).toMatchObject({ tenantId: 't1', category: 'merchant' });
    expect(roles.length).toBeGreaterThan(1);
  });

  it('PINs through /api/staff/pins with the session token; a 401 refreshes once and retries', async () => {
    const s = setters();
    fetchMock.mockResolvedValueOnce({ status: 401, ok: false, json: async () => null });
    renderHook(() => useStaffData({ tenantId: 't1', ...s }));
    await waitFor(() => expect(s.setStaffPins).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]).toEqual(['/api/staff/pins', { headers: { Authorization: 'Bearer tok' } }]);
    expect(s.setStaffPins).toHaveBeenCalledWith({ s1: '1234', s2: 'legacy' });
  });

  it('orders, branches and overrides of this shop, mapped', async () => {
    const s = setters();
    renderHook(() => useStaffData({ tenantId: 't1', ...s }));
    await waitFor(() => expect(s.setOverrides).toHaveBeenCalled());
    await waitFor(() => expect(s.setBranches).toHaveBeenCalled());
    await waitFor(() => expect(s.setOrders).toHaveBeenCalled());
    expect(s.setOverrides).toHaveBeenCalledWith({ s1: { 'orders.delete': true } });
    expect(s.setBranches.mock.calls[0][0][0]).toMatchObject({ id: 'b1', tenantId: 't1', isMain: true });
    expect(s.setOrders.mock.calls[0][0][0]).toMatchObject({ id: 'o1', customerId: 'c1', customerName: 'خالد', totalAmount: 10, assignedTo: 's1' });
    for (const t of ['orders', 'branches', 'user_permission_overrides']) expect(calls.q).toContain(`${t}.eq(tenant_id,t1)`);
  });

  it('three channels, let go on unmount; the loaders come back for the screen to call again', async () => {
    const s = setters();
    const { result, unmount } = renderHook(() => useStaffData({ tenantId: 't1', ...s }));
    await waitFor(() => expect(s.setStaff).toHaveBeenCalled());
    expect(calls.channels).toEqual(['staff-changes', 'roles-changes', 'overrides-changes']);
    expect(typeof result.current.fetchRoles).toBe('function');
    expect(typeof result.current.fetchOverrides).toBe('function');
    expect(typeof result.current.fetchStaffPins).toBe('function');
    unmount();
    expect(calls.removed).toBe(3);
  });

  // seen-customer-videos-fix-task.md (found filming video 8): `staff` is not in the realtime publication (its
  // rows carry pin_hash), so «staff-changes» never fires and a person added in their own window never showed
  // until the page was reloaded. The screen loads the staff again itself.
  it('gives the staff loader back too, for the screen to call after adding someone', async () => {
    const s = setters();
    const { result } = renderHook(() => useStaffData({ tenantId: 't1', ...s }));
    await waitFor(() => expect(s.setStaff).toHaveBeenCalledTimes(1));
    expect(typeof result.current.fetchStaff).toBe('function');
    await result.current.fetchStaff();
    expect(s.setStaff).toHaveBeenCalledTimes(2);
    expect(calls.q.filter((q) => q.startsWith('staff.select(')).every((q) => !q.includes('pin_hash'))).toBe(true);
  });

  it('no shop yet: nothing is loaded', async () => {
    const s = setters();
    renderHook(() => useStaffData({ tenantId: '', ...s }));
    await new Promise((r) => setTimeout(r, 20));
    expect(calls.q).toEqual([]);
    expect(calls.channels).toEqual([]);
  });
});
