// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-remove-pos-mens-tailoring-task.md, phase 4 item 1: «تسديد كل المديونية» on the customer's page.
const state = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  permissions: ['payments.collect'] as string[],
  gate: 'open' as 'open' | 'cancel',
  shiftId: 'sh1' as string | null,
  rpc: [] as Array<[string, Record<string, unknown>]>,
  refuse: null as null | { message: string },
  confirmed: true,
  toasts: [] as string[],
}));
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: () => {
      const q: any = {};
      for (const m of ['select', 'eq', 'neq', 'gt']) q[m] = () => q;
      q.order = async () => ({ data: state.rows, error: null });
      return q;
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      state.rpc.push([name, args]);
      return state.refuse ? { data: null, error: state.refuse } : { data: { paid_amount: 999, remaining_amount: 0 }, error: null };
    },
  },
}));
vi.mock('../celebrate/celebrate', () => ({ celebrate: async () => null })); // its own test: pos/debtSettle.celebrate
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'موظف' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => state.permissions.includes(p), loading: false }) }));
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm: async () => state.confirmed }) }));
vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ success: (m: string) => state.toasts.push('ok:' + m), error: (m: string, d?: string) => state.toasts.push('error:' + (d ?? m)) }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('motion/react', () => ({ useReducedMotion: () => true }));
vi.mock('../shift/useShiftGate', () => ({
  useShiftGate: () => ({ ensure: async () => state.gate, window: <div data-testid="shift-window" />, currentShiftId: () => state.shiftId }),
}));
vi.mock('../pos/DebtSettleModal', () => ({
  default: (p: any) => (
    <div data-testid="debt-window">
      <p data-testid="debt-total">{p.customerUnpaidBalance}</p>
      <p data-testid="debt-orders">{p.debtOrders.map((o: any) => o.orderNumber).join(',')}</p>
      <button onClick={p.handleSettleAllDebt}>settle-all</button>
      <button onClick={() => p.handleSettleDebtOrder(p.debtOrders[0])}>settle-first</button>
      <button onClick={() => p.setIsDebtModalOpen(false)}>close</button>
    </div>
  ),
}));

import CustomerDebtSettle from './CustomerDebtSettle';

const row = (n: number, remaining: number) => ({ id: 'o' + n, order_number: n, order_date: '2026-12-0' + n, total_amount: 300, paid_amount: 300 - remaining, remaining_amount: remaining });
const onSettled = vi.fn();
const show = () => render(<CustomerDebtSettle tenantId="t1" customer={{ id: 'c1', name: 'عميل الاختبار' } as any} onSettled={onSettled} />);
const button = () => screen.queryByRole('button', { name: /customers\.settle_all_debt/ });

afterEach(() => {
  cleanup(); onSettled.mockClear();
  Object.assign(state, { rows: [], permissions: ['payments.collect'], gate: 'open', shiftId: 'sh1', rpc: [], refuse: null, confirmed: true, toasts: [] });
});

describe('«تسديد كل المديونية» on the customer\'s page', () => {
  it('shows when the customer owes on more than one order, with what is owed in all', async () => {
    state.rows = [row(1, 100), row(2, 50)];
    show();
    await waitFor(() => expect(button()).toBeTruthy());
    expect(button()!.textContent).toContain('150.00');
  });

  it('not for one order (its own payment is on the order), and not for none', async () => {
    state.rows = [row(1, 100)];
    show();
    await new Promise((r) => setTimeout(r, 30));
    expect(button()).toBeNull();
  });

  it('not for someone who may not take a payment', async () => {
    state.rows = [row(1, 100), row(2, 50)];
    state.permissions = ['customers.view'];
    show();
    await new Promise((r) => setTimeout(r, 30));
    expect(button()).toBeNull();
  });

  it('opens the same window as the selling screen, with the orders oldest first', async () => {
    state.rows = [row(1, 100), row(2, 50)];
    show();
    fireEvent.click(await screen.findByRole('button', { name: /customers\.settle_all_debt/ }));
    expect((await screen.findByTestId('debt-orders')).textContent).toBe('1,2');
    expect(screen.getByTestId('debt-total').textContent).toBe('150');
  });

  it('no open shift: the shift window first; called off, the debt window does not open', async () => {
    state.rows = [row(1, 100), row(2, 50)];
    state.gate = 'cancel';
    show();
    fireEvent.click(await screen.findByRole('button', { name: /customers\.settle_all_debt/ }));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('debt-window')).toBeNull();
    expect(screen.getByTestId('shift-window')).toBeTruthy();
  });

  it('settling all: one payment per order through record_order_payment, in cash, on the open shift', async () => {
    state.rows = [row(1, 100), row(2, 50)];
    show();
    fireEvent.click(await screen.findByRole('button', { name: /customers\.settle_all_debt/ }));
    fireEvent.click(await screen.findByText('settle-all'));
    await waitFor(() => expect(state.rpc).toHaveLength(2));
    expect(state.rpc.map(([name, a]) => [name, a.p_order_id, a.p_amount, a.p_method, a.p_shift_id])).toEqual([
      ['record_order_payment', 'o1', 100, 'cash', 'sh1'],
      ['record_order_payment', 'o2', 50, 'cash', 'sh1'],
    ]);
    expect(state.rpc.every(([, a]) => typeof a.p_operation_id === 'string' && (a.p_operation_id as string).length > 10)).toBe(true);
    await waitFor(() => expect(screen.queryByTestId('debt-window')).toBeNull());
    expect(state.toasts).toEqual(['ok:pos.debt_settled_all']);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('not confirmed: nothing is paid', async () => {
    state.rows = [row(1, 100), row(2, 50)];
    state.confirmed = false;
    show();
    fireEvent.click(await screen.findByRole('button', { name: /customers\.settle_all_debt/ }));
    fireEvent.click(await screen.findByText('settle-all'));
    await new Promise((r) => setTimeout(r, 30));
    expect(state.rpc).toEqual([]);
  });

  it('one order from the window: paid, and it leaves the list', async () => {
    state.rows = [row(1, 100), row(2, 50)];
    show();
    fireEvent.click(await screen.findByRole('button', { name: /customers\.settle_all_debt/ }));
    fireEvent.click(await screen.findByText('settle-first'));
    await waitFor(() => expect(screen.getByTestId('debt-orders').textContent).toBe('2'));
    expect(state.rpc.map(([, a]) => [a.p_order_id, a.p_amount])).toEqual([['o1', 100]]);
    expect(screen.getByTestId('debt-total').textContent).toBe('50');
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('a refused payment is said, and the orders stay as they are', async () => {
    state.rows = [row(1, 100), row(2, 50)];
    state.refuse = { message: 'x' };
    show();
    fireEvent.click(await screen.findByRole('button', { name: /customers\.settle_all_debt/ }));
    fireEvent.click(await screen.findByText('settle-all'));
    await waitFor(() => expect(state.toasts.length).toBeGreaterThan(0));
    expect(state.toasts[0].startsWith('error:')).toBe(true);
    expect(screen.getByTestId('debt-orders').textContent).toBe('1,2');
    expect(onSettled).not.toHaveBeenCalled();
  });
});
