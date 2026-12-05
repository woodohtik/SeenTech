// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

const scrollToPageTop = vi.fn();
vi.mock('../ui/keepFocusAboveBar', () => ({ scrollToPageTop: (el: HTMLElement | null) => scrollToPageTop(el) }));

import { OrderPageHeader, orderBackLabelKey } from './OrderPageHeader';

afterEach(cleanup);

// seen-order-page-look-saudi-names-task.md, phase 1: the new order is a page --
// the app's page header (an h2), a way back, and no window title strip or ×.
describe('OrderPageHeader', () => {
  it('the page title as an h2, the line under it, and «رجوع» that goes back', () => {
    const onBack = vi.fn();
    render(<OrderPageHeader saved={false} backLabel="رجوع للطلبات" onBack={onBack} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('orders.create_new_order');
    expect(screen.getByText('orders.new_order_subtitle')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'رجوع للطلبات' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'common.close' })).toBeNull();
  });

  // After PR #26: opened from a scrolled list, the page started where that
  // list was, its header out of sight.
  it('the page opens at its top, not at the scroll of the page it came from', () => {
    render(<OrderPageHeader saved={false} backLabel="رجوع للطلبات" onBack={() => {}} />);
    expect(scrollToPageTop).toHaveBeenCalledWith(screen.getByRole('button', { name: 'رجوع للطلبات' }));
  });

  it('after a save at the till: «تم حفظ الطلب»', () => {
    render(<OrderPageHeader saved backLabel="x" onBack={() => {}} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('orders.receipt_saved');
  });

  it('the way back is named by where the page was opened from', () => {
    expect(orderBackLabelKey('pos')).toBe('orders.back_to_pos');
    expect(orderBackLabelKey('customers')).toBe('orders.back_to_customers');
    expect(orderBackLabelKey('orders')).toBe('orders.back_to_orders');
    expect(orderBackLabelKey(null)).toBe('orders.back_to_orders');
  });
});
