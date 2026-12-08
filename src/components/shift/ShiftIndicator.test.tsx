// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// seen-remove-pos-mens-tailoring-task.md, phase 2 item 5.
const state = vi.hoisted(() => ({
  shift: null as { id: string } | null,
  // What get_shift_cash_balance returns: one row of the drawer's numbers (RETURNS TABLE), `total` its balance.
  balance: [{ opening: 100, sales: 300, deposits: 0, withdrawals: 50, returns: 0, total: 350 }] as unknown,
  fails: false,
  permissions: ['shifts.manage'] as string[],
  rpc: [] as unknown[],
}));
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: () => {
      const q: any = {};
      for (const m of ['select', 'eq']) q[m] = () => q;
      q.maybeSingle = async () => (state.fails ? { data: null, error: { message: 'Failed to fetch' } } : { data: state.shift, error: null });
      return q;
    },
    rpc: async (name: string, args: unknown) => { state.rpc.push([name, args]); return { data: state.balance, error: state.balance === null ? { message: 'x' } : null }; },
  },
}));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'موظف' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => state.permissions.includes(p), loading: false }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));

import ShiftIndicator from './ShiftIndicator';

const show = () => render(<MemoryRouter><ShiftIndicator tenantId="t1" /></MemoryRouter>);
afterEach(() => { cleanup(); state.shift = null; state.balance = [{ opening: 100, sales: 300, deposits: 0, withdrawals: 50, returns: 0, total: 350 }]; state.fails = false; state.permissions = ['shifts.manage']; state.rpc = []; });

describe('the shift indicator at the head of the orders and of «الوصول السريع»', () => {
  it('no shift: «ما فيه وردية», and pressing it opens «الصندوق والفواتير»', async () => {
    show();
    const link = await screen.findByRole('link', { name: 'shift_gate.no_shift' });
    expect(link.getAttribute('href')).toBe('/sales');
    expect(state.rpc).toEqual([]);
  });

  it('an open shift: «الوردية مفتوحة · الرصيد», the drawer\'s balance by the same function as the sales screen', async () => {
    state.shift = { id: 'sh1' };
    show();
    const link = await screen.findByRole('link');
    await waitFor(() => expect(link.textContent).toContain('350.00'));
    expect(link.textContent).toContain('shift_gate.shift_open');
    expect(link.getAttribute('href')).toBe('/sales');
    expect(state.rpc).toEqual([['get_shift_cash_balance', { p_shift_id: 'sh1' }]]);
  });

  it('the balance is the total of the row, whether the row comes alone or in a list', async () => {
    state.shift = { id: 'sh1' };
    state.balance = { opening: 0, sales: 0, deposits: 100, withdrawals: 0, returns: 0, total: 100 };
    show();
    const link = await screen.findByRole('link');
    await waitFor(() => expect(link.textContent).toContain('100.00'));
  });

  it('a row with no total says the shift is open, with no made-up balance', async () => {
    state.shift = { id: 'sh1' };
    state.balance = [];
    show();
    const link = await screen.findByRole('link');
    await waitFor(() => expect(link.textContent).toContain('shift_gate.shift_open'));
    expect(link.textContent).not.toMatch(/\d/);
  });

  it('an open shift whose balance cannot be read still says it is open', async () => {
    state.shift = { id: 'sh1' };
    state.balance = null;
    show();
    const link = await screen.findByRole('link');
    expect(link.textContent).toContain('shift_gate.shift_open');
    expect(link.textContent).not.toContain('NaN');
  });

  it('not for someone who does not run a shift (the tailor, the accountant)', async () => {
    state.permissions = ['orders.view', 'invoices.view'];
    show();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('no network: says nothing rather than a false «no shift»', async () => {
    state.fails = true;
    show();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('link')).toBeNull();
  });
});
