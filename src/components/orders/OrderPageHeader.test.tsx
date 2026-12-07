// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

const scrollToPageTop = vi.fn();
vi.mock('../ui/keepFocusAboveBar', () => ({ scrollToPageTop: (el: HTMLElement | null) => scrollToPageTop(el) }));

import { OrderPageHeader, orderBackLabelKey, orderTabWithError } from './OrderPageHeader';

afterEach(cleanup);

// seen-order-page-look-saudi-names-task.md, phase 1: the new order is a page --
// the app's page header (an h2), a way back, and no window title strip or ×.
describe('OrderPageHeader', () => {
  // seen-quick-start-and-no-scroll-order-task.md, phase 3: one line -- the way back, then «طلب جديد».
  it('the page title as an h2 on one line with «رجوع» that goes back, and no line under it', () => {
    const onBack = vi.fn();
    render(<OrderPageHeader saved={false} backLabel="رجوع للطلبات" onBack={onBack} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('orders.new_order_title');
    expect(screen.queryByText('orders.new_order_subtitle')).toBeNull();
    expect(document.querySelector('[data-order-top]')!.firstElementChild).toBe(screen.getByRole('button', { name: 'رجوع للطلبات' }));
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

  it('what the page puts at the line\'s end (the notes and photos icons on a phone) comes after the title', () => {
    render(<OrderPageHeader saved={false} backLabel="رجوع" onBack={() => {}}><button>صور</button></OrderPageHeader>);
    expect(document.querySelector('[data-order-top]')!.lastElementChild!.textContent).toBe('صور');
  });

  // Phase 3 item 7: on a phone «تأكيد» with a field missing opens the tab that holds it.
  it('a missing field in the other tab opens that tab; one in the open tab keeps it', () => {
    expect(orderTabWithError('pieces', { pieces: false, pay: true })).toBe('pay');
    expect(orderTabWithError('pay', { pieces: true, pay: false })).toBe('pieces');
    expect(orderTabWithError('pieces', { pieces: true, pay: true })).toBe('pieces');
    expect(orderTabWithError('pay', { pieces: true, pay: true })).toBe('pay');
    expect(orderTabWithError('pay', { pieces: false, pay: false })).toBe('pay');
  });

  it('the way back is named by where the page was opened from', () => {
    expect(orderBackLabelKey('pos')).toBe('orders.back_to_pos');
    expect(orderBackLabelKey('customers')).toBe('orders.back_to_customers');
    expect(orderBackLabelKey('orders')).toBe('orders.back_to_orders');
    expect(orderBackLabelKey(null)).toBe('orders.back_to_orders');
  });
});
