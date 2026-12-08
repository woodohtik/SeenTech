// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));
vi.mock('../../offers/OffersSummary', () => ({ default: () => <div data-testid="offers" /> }));

import { OrderMoneyCard } from './OrderMoneyCard';
import { PAYMENT_METHODS } from './paymentMethods';

afterEach(cleanup);

const TOTALS = { itemsTotal: 500, discount: 0, subtotal: 500, vat: 75, total: 575, taxRate: 15, offerDiscount: 0 };
const OFFERS = { lineDiscounts: [], applied: [], total: 0, removed: [], nudges: [] } as any;
let values: () => any = () => ({});

function Card(props: Partial<React.ComponentProps<typeof OrderMoneyCard>>) {
  const { register, getValues, watch, setValue } = useForm<any>({ defaultValues: { discountAmount: 0, paidAmount: 0, paymentMethod: 'cash' } });
  values = getValues;
  return (
    <OrderMoneyCard totals={TOTALS} tax={{ enabled: true, vatRatePercentage: 15 }} offers={OFFERS} onToggleOffer={() => {}} canDiscount
      register={register} paymentMethod={watch('paymentMethod')} onPaymentMethod={(id) => setValue('paymentMethod', id)} paidAmount={Number(watch('paidAmount')) || 0} {...props} />
  );
}

// seen-quick-start-and-no-scroll-order-task.md, phase 3 item 4: the money card is shorter,
// with the same fields and the same sums.
describe('the new order\'s money card', () => {
  for (const shape of [{}, { tight: true }, { tight: true, dense: true }]) {
    it(`the sum, the tax, the total, the discount, the paid amount and what is left (${JSON.stringify(shape)})`, () => {
      render(<Card {...shape} />);
      const card = document.querySelector('[data-order-money]')!;
      expect(card.textContent).toContain('orders.fit.subtotal 500.00');
      expect(card.textContent).toContain('(15%) 75.00');
      expect(document.querySelector('[data-order-total]')!.textContent).toBe('575.00');
      fireEvent.change(screen.getByLabelText('orders.discount_label'), { target: { value: '25' } });
      fireEvent.change(screen.getByLabelText('orders.fit.paid_now'), { target: { value: '200' } });
      expect(values()).toMatchObject({ discountAmount: '25', paidAmount: '200' });
      expect(document.querySelector('[data-order-remaining]')!.textContent).toBe('375.00');
      expect(screen.getByTestId('offers')).toBeTruthy();
    });
  }

  it('every way to pay is a button, and the chosen one is pressed', () => {
    render(<Card />);
    const group = screen.getByRole('group', { name: 'orders.payment_method_label' });
    expect(group.querySelectorAll('button')).toHaveLength(PAYMENT_METHODS.length);
    expect(screen.getByRole('button', { name: PAYMENT_METHODS[0].labelKey }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: PAYMENT_METHODS[1].labelKey }));
    expect(values().paymentMethod).toBe(PAYMENT_METHODS[1].id);
    expect(screen.getByRole('button', { name: PAYMENT_METHODS[1].labelKey }).getAttribute('aria-pressed')).toBe('true');
  });

  // seen-home-order-login-polish-task.md, phase 2, items 4 and 5.
  it('«الدفع عند الاستلام» is «عند الاستلام» on its button, in one line; the whole name stays for a screen reader and on hover', () => {
    render(<Card />);
    const cod = screen.getByRole('button', { name: 'common.payment_methods.cash_on_delivery' });
    expect(cod.textContent).toBe('common.payment_methods.cash_on_delivery_short');
    expect(cod.getAttribute('title')).toBe('common.payment_methods.cash_on_delivery');
    const name = cod.querySelector('[data-pay-name]')!;
    expect(name.className).toContain('whitespace-nowrap');
    expect(cod.innerHTML).not.toContain('line-clamp');
    // The others are named by their own words: no second name to read.
    expect(screen.getByRole('button', { name: 'common.payment_methods.cash' }).hasAttribute('aria-label')).toBe(false);
  });

  it('each payment button holds its icon and its name in one group, 6px apart, centred together', () => {
    render(<Card />);
    const buttons = [...screen.getByRole('group', { name: 'orders.payment_method_label' }).querySelectorAll('button')];
    expect(buttons).toHaveLength(4);
    for (const button of buttons) {
      expect(button.children).toHaveLength(1);
      const group = button.firstElementChild!;
      expect(group.className).toContain('inline-flex');
      expect(group.className).toContain('gap-1.5');
      expect(group.querySelector('svg')).toBeTruthy();
      expect(button.className).toContain('justify-center');
    }
  });

  it('no discount without the permission; no tax line where the shop has none', () => {
    render(<Card canDiscount={false} tax={{ enabled: false, vatRatePercentage: 0 }} tight />);
    expect(screen.queryByLabelText('orders.discount_label')).toBeNull();
    expect(document.querySelector('[data-order-money]')!.textContent).not.toContain('%');
    expect(screen.getByLabelText('orders.fit.paid_now')).toBeTruthy();
  });

  it('what is left is red only when something is owed', () => {
    const { rerender } = render(<Card paidAmount={0} />);
    expect(document.querySelector('[data-order-remaining]')!.className).toContain('bg-danger');
    rerender(<Card paidAmount={575} />);
    expect(document.querySelector('[data-order-remaining]')!.className).not.toContain('bg-danger');
  });
});

// seen-remove-pos-mens-tailoring-task.md, phase 2 item 1: under the paid amount.
describe('the shift notice', () => {
  for (const shape of [{}, { tight: true }, { tight: true, dense: true }]) {
    it(`sits right after the paid amount, inside the card (${JSON.stringify(shape)})`, () => {
      render(<Card {...shape} shiftNotice={<p data-testid="shift-notice">ما فيه وردية مفتوحة</p>} />);
      const card = document.querySelector('[data-order-money]')!;
      const notice = screen.getByTestId('shift-notice');
      const paid = screen.getByLabelText('orders.fit.paid_now');
      expect(card.contains(notice)).toBe(true);
      expect(paid.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Nothing of the card stands between the amount and its notice but the amount's own row.
      const remaining = document.querySelector('[data-order-remaining]')!;
      expect(notice.compareDocumentPosition(remaining) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  }

  it('the card is as it was when there is nothing to say', () => {
    render(<Card />);
    const plain = document.querySelector('[data-order-money]')!.innerHTML;
    cleanup();
    render(<Card shiftNotice={null} />);
    expect(document.querySelector('[data-order-money]')!.innerHTML).toBe(plain);
  });
});
