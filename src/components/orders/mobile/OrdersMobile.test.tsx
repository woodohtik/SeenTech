// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// seen-mobile-first-task.md, phase 2: «الطلبات» on the phone -- chips, a card per order with ONE button,
// the card's sheet with every action and «حذف» last, and the other filters in a sheet.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k), i18n: { language: 'ar' } }) }));
vi.mock('../../shift/ShiftIndicator', () => ({ default: () => <p>shift</p> }));
let hasWork = false;
const runSheet = vi.fn();
vi.mock('../../measurements/useMeasurementSheetExport', () => ({ useMeasurementSheetExport: () => ({ busy: false, run: runSheet }) }));
vi.mock('../../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 'S1' } }) }));
vi.mock('../../myWork/useHasMyWork', () => ({ useHasMyWork: (id?: string) => ({ has: hasWork && id === 'S1', settled: true }) }));

import { OrdersMobile, periodRange, type OrdersMobileProps } from './OrdersMobile';
import type { Order } from '../../../types';

const order = (id: string, status: string, more: Partial<Order> = {}): Order => ({
  id, customerName: `عميل ${id}`, status, orderNumber: Number(id), totalAmount: 300, paidAmount: 100, remainingAmount: 200,
  deliveryDate: '2099-01-01', orderDate: '2026-12-01', ...more,
} as Order);
const STATUSES = ['received', 'cutting', 'sewing', 'ready', 'delivered', 'cancelled'];

function show(orders: Order[], more: Partial<OrdersMobileProps> = {}) {
  const on = { details: vi.fn(), invoice: vi.fn(), print: vi.fn(), track: vi.fn(), status: vi.fn(), remove: vi.fn(), exportAll: vi.fn() };
  const props: OrdersMobileProps = {
    tenantId: 't', orders, shown: orders, tab: 'active', onTab: vi.fn(), status: '', onStatus: vi.fn(), onRange: vi.fn(),
    stages: [], statuses: STATUSES, money: (n) => `${n} ر.س`, can: { update: true, invoice: true, details: true, remove: true, prices: true }, on, ...more,
  };
  render(<MemoryRouter><OrdersMobile {...props} /></MemoryRouter>);
  return { on, props };
}
afterEach(() => { cleanup(); hasWork = false; });

describe('the orders list on the phone', () => {
  it('a chip per stage with its count, and «الكل»', () => {
    show([order('1', 'cutting'), order('2', 'cutting'), order('3', 'ready')]);
    const chips = within(screen.getByRole('radiogroup', { name: 'mobile.orders.chips' })).getAllByRole('radio');
    expect(chips.map((c) => c.textContent)).toEqual(['mobile.orders.all3', expect.stringMatching(/2$/), expect.stringMatching(/1$/)]);
  });

  it('a card has ONE button: a ready order is handed over, another moves on', () => {
    const { on } = show([order('1', 'ready'), order('2', 'cutting')]);
    fireEvent.click(screen.getByRole('button', { name: 'mobile.orders.deliver' }));
    expect(on.status).toHaveBeenCalledWith('1', 'delivered');
    fireEvent.click(screen.getByRole('button', { name: 'mobile.orders.next_status' }));
    expect(on.status).toHaveBeenCalledWith('2', 'sewing');
  });

  it('no button for a person who may not move orders on', () => {
    show([order('1', 'ready')], { can: { update: false, invoice: true, details: true, remove: true, prices: true } });
    expect(screen.queryByRole('button', { name: 'mobile.orders.deliver' })).toBeNull();
  });

  it('a late order\'s button messages the customer', () => {
    const { on } = show([order('1', 'cutting', { deliveryDate: '2020-01-01', trackingToken: 'tok' })]);
    fireEvent.click(screen.getByRole('button', { name: 'mobile.orders.message' }));
    expect(on.track).toHaveBeenCalled();
  });

  it('the card opens its sheet: every action by name, «حذف» last', () => {
    const { on } = show([order('7', 'cutting')]);
    fireEvent.click(screen.getByRole('button', { name: 'عميل 7' }));
    const dialog = screen.getByRole('dialog');
    const names = within(dialog).getAllByRole('button').map((b) => b.textContent?.trim()).filter(Boolean);
    expect(names.indexOf('common.delete')).toBe(names.filter((n) => !n!.startsWith('mobile.orders.next')).length - 1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.delete' }));
    expect(on.remove).toHaveBeenCalledWith('7', '7');
  });

  it('the order\'s sheet: what is left is red only when something is left', () => {
    show([order('1', 'cutting'), order('2', 'cutting', { paidAmount: 300, remainingAmount: 0 })]);
    const left = (name: string) => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(name) }));
      const value = within(screen.getByRole('dialog')).getByText('mobile.orders.remaining').nextElementSibling!;
      return [value.textContent, value.classList.contains('text-danger')];
    };
    expect(left('عميل 1')).toEqual(['200 ر.س', true]);
    cleanup();
    show([order('2', 'cutting', { paidAmount: 300, remainingAmount: 0 })]);
    expect(left('عميل 2')).toEqual(['0 ر.س', false]);
  });

  it('the filter sheet: the tab and the period apply as chosen', () => {
    const { props } = show([order('1', 'cutting')]);
    fireEvent.click(screen.getByRole('button', { name: 'mobile.filter' }));
    fireEvent.click(screen.getByRole('radio', { name: 'orders.completed_orders' }));
    expect(props.onTab).toHaveBeenCalledWith('completed');
    fireEvent.click(screen.getByRole('radio', { name: 'mobile.orders.today' }));
    expect(props.onRange).toHaveBeenCalled();
  });

  it('twenty cards at first, then «عرض المزيد»', () => {
    show(Array.from({ length: 25 }, (_, i) => order(String(i + 1), 'cutting')));
    expect(screen.getAllByRole('listitem')).toHaveLength(20);
    fireEvent.click(screen.getByRole('button', { name: 'mobile.list_more' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(25);
  });

  it('the periods', () => {
    const now = new Date(2026, 11, 15);
    expect(periodRange('all', now)).toEqual(['', '']);
    expect(periodRange('today', now)).toEqual(['2026-12-15', '2026-12-15']);
    expect(periodRange('week', now)).toEqual(['2026-12-09', '2026-12-15']);
    expect(periodRange('month', now)).toEqual(['2026-12-01', '2026-12-15']);
  });

  // golden 21: «شغلي» was a tab inside «الطلبات» (OrdersTabs), the desktop's only; on the phone it is in the chips' row.
  it('«شغلي», for whoever has work: a 44px link in the chips\' row, to /my-work; for anyone else, nothing', () => {
    show([order('1', 'cutting')]);
    expect(screen.queryByRole('link', { name: 'my_work.title' })).toBeNull();
    cleanup();
    hasWork = true;
    show([order('1', 'cutting')]);
    const link = screen.getByRole('link', { name: 'my_work.title' });
    expect(link.getAttribute('href')).toBe('/my-work');
    expect(link.className).toContain('h-11');
    expect(link.closest('[data-chip-bar]')).not.toBeNull();
  });

  // golden 13: «ورقة المقاسات» was the computer row's ruler (OrderSheetButton), shown on phones too; on the card's sheet now.
  it('«ورقة المقاسات» in the card\'s sheet: print and PDF, the computer row\'s sheet; none with no measurements', () => {
    show([order('7', 'cutting')], { measurements: () => ({ length: 58 }), unit: 'inch' });
    fireEvent.click(screen.getByRole('button', { name: 'عميل 7' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'measurement_sheet.button: measurement_sheet.download' }));
    expect(runSheet).toHaveBeenLastCalledWith('pdf', expect.objectContaining({ kind: 'filled', customerName: 'عميل 7', orderNumber: 7, unit: 'inch', pieces: [expect.objectContaining({ values: { length: 58 } })] }));
    cleanup();
    show([order('7', 'cutting')], { measurements: () => ({ length: 58 }), unit: 'inch' });
    fireEvent.click(screen.getByRole('button', { name: 'عميل 7' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'measurement_sheet.button: measurement_sheet.print' }));
    expect(runSheet).toHaveBeenLastCalledWith('print', expect.objectContaining({ kind: 'filled' }));
    cleanup();
    show([order('7', 'cutting')], { measurements: () => null });
    fireEvent.click(screen.getByRole('button', { name: 'عميل 7' }));
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: /measurement_sheet/ })).toBeNull();
  });
});
