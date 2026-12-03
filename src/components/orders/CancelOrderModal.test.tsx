// @vitest-environment jsdom
/**
 * seen-live-audit-round5-2026-12-03-task.md, M1 (founder question 1): the
 * cancel window refunded a paid order in cash only. It asks how the money goes
 * back -- cash from the drawer, or a bank transfer -- and passes that on.
 */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CancelOrderModal from './CancelOrderModal';

afterEach(cleanup);
const t = ((k: string) => k) as any;
const i18n = { language: 'ar' } as any;

const open = (paidAmount: number, confirmCancel = vi.fn(async () => {})) => {
  render(<CancelOrderModal i18n={i18n} t={t} cancelTarget={{ id: 'o27', orderNumber: 27, paidAmount } as any}
    cancelReason="العميل عدل" setCancelReason={() => {}} confirmCancel={confirmCancel} isCancelling={false} setCancelTarget={() => {}} />);
  return confirmCancel;
};

describe('cancelling a paid order', () => {
  it('asks how to refund, and passes a bank transfer on', () => {
    const confirm = open(100);
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.bank_transfer' }));
    expect(screen.getByText('orders.cancel_refund_note_transfer')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'orders.cancel_confirm' }));
    expect(confirm).toHaveBeenCalledWith('bank_transfer');
  });

  it('refunds in cash unless told otherwise', () => {
    const confirm = open(100);
    fireEvent.click(screen.getByRole('button', { name: 'orders.cancel_confirm' }));
    expect(confirm).toHaveBeenCalledWith('cash');
  });

  it('an unpaid order has nothing to refund and asks nothing', () => {
    open(0);
    expect(screen.queryByRole('button', { name: 'common.payment_methods.cash' })).toBeNull();
  });
});
