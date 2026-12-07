// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : o?.date !== undefined ? `${k}:${o.date}` : k), i18n: { language: 'en' } }),
}));
vi.mock('../ui/keepFocusAboveBar', () => ({ scrollToPageTop: () => undefined }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }), isRtlLang: () => true }));
const pick = vi.fn();
vi.mock('./customerPickList', async (orig) => ({ ...(await orig<typeof import('./customerPickList')>()), useOrderCustomerPick: (...a: unknown[]) => pick(...a) }));
const modalProps = vi.fn();
vi.mock('./form/QuickAddCustomerModal', () => ({
  default: (p: any) => { modalProps(p); return <div role="dialog"><button onClick={() => p.onAdded({ id: 'new-1', name: 'جديد' })}>stub-save</button></div>; },
}));

import { OrderCustomerPick } from './OrderCustomerPick';

afterEach(() => { cleanup(); pick.mockReset(); modalProps.mockClear(); });
const rows = [
  { id: 'c1', name: 'عبدالله القحطاني', phone: '+966551234567', lastOrderAt: '2026-11-28T09:00:00Z' },
  { id: 'c2', name: 'مؤسسة الأناقة', phone: '+966560001122', companyName: 'الأناقة للزي الموحد', lastOrderAt: null },
  { id: 'c3', name: 'ناصر', phone: '+966544455667' },
];
const state = (over: object = {}) => ({ rows, loading: false, offline: false, failed: false, ...over });
const show = (onPick = vi.fn(), onBack = vi.fn()) => {
  render(<OrderCustomerPick tenantId="t1" backLabel="back" onBack={onBack} onPick={onPick} />);
  return { onPick, onBack };
};

// seen-order-flow-customer-first-task.md, phase 1.
describe('«طلب جديد»: the customer first', () => {
  it('lists the customers with their mobile and last order, each with «اختيار»', () => {
    pick.mockReturnValue(state());
    const { onPick } = show();
    const list = within(screen.getByTestId('order-customer-list')).getAllByRole('listitem');
    expect(list).toHaveLength(3);
    expect(list[0].textContent).toContain('+966551234567');
    expect(list[0].textContent).toContain('orders.pick.last_order:');
    expect(list[1].textContent).toContain('الأناقة للزي الموحد');
    expect(list[1].textContent).toContain('orders.pick.no_orders');
    // Not known (the saved list, offline): nothing is said about their orders.
    expect(list[2].textContent).not.toMatch(/last_order|no_orders/);
    fireEvent.click(screen.getByRole('button', { name: 'orders.pick.choose_named:مؤسسة الأناقة' }));
    expect(onPick).toHaveBeenCalledWith('c2');
  });

  it('what is typed is what the list is asked for', () => {
    pick.mockReturnValue(state());
    show();
    fireEvent.change(screen.getByRole('searchbox', { name: 'orders.pick.search' }), { target: { value: 'فهد' } });
    expect(pick).toHaveBeenLastCalledWith('t1', 'فهد');
  });

  it('nobody by that name or number: says so, and adds them with what was typed', () => {
    pick.mockReturnValue(state({ rows: [] }));
    const { onPick } = show();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '0501234567' } });
    expect(screen.getByText('orders.pick.not_found')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'orders.pick.add_typed' }));
    expect(modalProps.mock.calls.at(-1)![0]).toMatchObject({ tenantId: 't1', initialPhone: '0501234567' });
    // Saved: straight on to the order with the new customer (question 3).
    fireEvent.click(screen.getByText('stub-save'));
    expect(onPick).toHaveBeenCalledWith('new-1');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('«عميل جديد» beside the search opens the same window, with a typed name', () => {
    pick.mockReturnValue(state());
    show();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'سلمان' } });
    fireEvent.click(screen.getByRole('button', { name: 'orders.pick.new_customer' }));
    expect(modalProps.mock.calls.at(-1)![0]).toMatchObject({ initialName: 'سلمان' });
  });

  it('a shop with no customers yet, the list loading, the saved list, and a failed read', () => {
    pick.mockReturnValue(state({ rows: [] }));
    show();
    expect(screen.getByText('orders.pick.empty')).toBeTruthy();
    cleanup();
    pick.mockReturnValue(state({ rows: [], loading: true }));
    show();
    expect(screen.getByRole('status').textContent).toBe('common.loading');
    cleanup();
    pick.mockReturnValue(state({ offline: true }));
    show();
    expect(screen.getByRole('status').textContent).toContain('orders.pick.offline');
    cleanup();
    pick.mockReturnValue(state({ rows: [], failed: true }));
    show();
    expect(screen.getByText('orders.pick.failed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'orders.pick.add_typed' })).toBeNull();
  });

  it('the way back is the page\'s own button', () => {
    pick.mockReturnValue(state());
    const { onBack } = show();
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(onBack).toHaveBeenCalled();
  });
});
