// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { SettlePaymentMethods, SETTLE_METHODS } from './SettlePaymentMethods';

afterEach(cleanup);

// seen-full-live-test-2026-12-13-task.md, م6: on delivery the dialog offered «الدفع عند الاستلام» (no sense then) and no bank transfer.
describe('«استكمال الدفع»: what the rest is paid with', () => {
  // seen-split-payment-task.md, phase 2 (d): a fourth, «نقدي + شبكة».
  it('cash, card, bank transfer and cash + card; never «الدفع عند الاستلام» or «دفع جزئي»', () => {
    expect(SETTLE_METHODS.map((m) => m.id)).toEqual(['cash', 'network', 'bank_transfer', 'split']);
    render(<SettlePaymentMethods method="cash" onMethod={() => {}} />);
    const names = screen.getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual(['common.payment_methods.cash', 'common.payment_methods.network', 'common.payment_methods.bank_transfer', 'common.payment_methods.split']);
    expect(names.join()).not.toMatch(/cash_on_delivery|partial/);
  });
  it('the chosen one is pressed, and a press chooses', () => {
    const onMethod = vi.fn();
    render(<SettlePaymentMethods method="network" onMethod={onMethod} />);
    expect(screen.getByRole('button', { name: 'common.payment_methods.network' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.bank_transfer' }));
    expect(onMethod).toHaveBeenCalledWith('bank_transfer');
  });
  it('four in two rows of two, each name on one line', () => {
    const { container } = render(<SettlePaymentMethods method="split" onMethod={() => {}} />);
    expect(container.firstElementChild?.className).toContain('grid-cols-2');
    expect(screen.getByRole('button', { name: 'common.payment_methods.split' }).getAttribute('aria-pressed')).toBe('true');
  });
});
