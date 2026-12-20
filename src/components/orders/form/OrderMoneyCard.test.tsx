// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));
vi.mock('../../offers/OffersSummary', () => ({ default: () => <div data-testid="offers" /> }));

import { OrderMoneyCard } from './OrderMoneyCard';
import { OrderFit } from './OrderInlinePage';
import { PAID_WITH } from './paymentMethods';
import { sentPaymentMethod } from '../../../utils/paymentStatus';

afterEach(cleanup);

const TOTALS = { itemsTotal: 500, discount: 0, subtotal: 500, vat: 75, total: 575, taxRate: 15, offerDiscount: 0 };
const OFFERS = { lineDiscounts: [], applied: [], total: 0, removed: [], nudges: [] } as any;
let values: () => any = () => ({});

function Card(props: Partial<React.ComponentProps<typeof OrderMoneyCard>>) {
  const { control, getValues, watch, setValue } = useForm<any>({ defaultValues: { discountAmount: 0, paidAmount: 0, paymentMethod: 'cash' } });
  values = getValues;
  return (
    <OrderMoneyCard totals={TOTALS} tax={{ enabled: true, vatRatePercentage: 15 }} offers={OFFERS} onToggleOffer={() => {}} canDiscount
      control={control} paymentMethod={watch('paymentMethod')} onPaymentMethod={(id) => setValue('paymentMethod', id)} paidAmount={Number(watch('paidAmount')) || 0}
      onPaidAmount={(n) => setValue('paidAmount', n)} {...props} />
  );
}

// seen-quick-start-and-no-scroll-order-task.md, phase 3 item 4: the money card is shorter,
// with the same fields and the same sums.
describe('the new order\'s money card', () => {
  for (const shape of [{}, { tight: true }, { tight: true, dense: true }]) {
    it(`the sum, the tax, the total, the discount, the paid amount and what is left (${JSON.stringify(shape)})`, () => {
      render(<Card {...shape} />);
      const card = document.querySelector('[data-order-money]')!;
      expect(card.textContent).toContain('orders.fit.before_tax 500.00'); // tax on: «قبل الضريبة» (seen-full-live-test-2026-12-13-task.md, م5)
      expect(card.textContent).toContain('(15%) 75.00');
      expect(document.querySelector('[data-order-total]')!.textContent).toBe('575.00');
      fireEvent.change(screen.getByLabelText('orders.discount_label'), { target: { value: '25' } });
      fireEvent.change(screen.getByLabelText('orders.fit.paid_now'), { target: { value: '200' } });
      expect(values()).toMatchObject({ discountAmount: 25, paidAmount: 200 });
      expect(document.querySelector('[data-order-remaining]')!.textContent).toBe('375.00');
      expect(screen.getByTestId('offers')).toBeTruthy();
    });
  }

  // seen-order-invoice-partial-payment-task.md, phase 1: «الحالة» follows what is paid; «دفع بـ» is what it was paid with.
  const state = () => screen.getByRole('group', { name: 'orders.pay_state.label' });
  const pressedState = () => [...state().querySelectorAll('button[aria-pressed="true"]')].map((b) => b.getAttribute('data-pay-state'));
  const paidWith = () => screen.queryByRole('group', { name: 'orders.pay_state.paid_with' });
  const typePaid = (v: string) => fireEvent.change(screen.getByLabelText('orders.fit.paid_now'), { target: { value: v } });

  for (const shape of [{}, { tight: true }, { tight: true, dense: true }]) {
    it(`the state follows what is typed: nothing, part, all (${JSON.stringify(shape)})`, () => {
      render(<Card {...shape} />);
      expect(pressedState()).toEqual(['unpaid']);
      typePaid('30');
      expect(pressedState()).toEqual(['partial']);
      typePaid('575');
      expect(pressedState()).toEqual(['paid']);
      typePaid('0');
      expect(pressedState()).toEqual(['unpaid']);
    });
  }

  it('the three states are named «عند الاستلام», «دفع جزئي» and «مدفوع»; the whole of «الدفع عند الاستلام» stays for a screen reader', () => {
    render(<Card />);
    const names = [...state().querySelectorAll('button')].map((b) => b.textContent);
    expect(names).toEqual(['common.payment_methods.cash_on_delivery_short', 'common.payment_methods.partial', 'orders.pay_state.paid']);
    const cod = screen.getByRole('button', { name: 'common.payment_methods.cash_on_delivery' });
    expect(cod.getAttribute('title')).toBe('common.payment_methods.cash_on_delivery');
    expect(cod.querySelector('[data-pay-name]')!.className).toContain('whitespace-nowrap');
  });

  it('after the discount: 30 of 100 is part paid, and the same 30 once the total comes down to 30 is paid', () => {
    const { rerender } = render(<Card totals={{ ...TOTALS, total: 100 }} />);
    typePaid('30');
    expect(pressedState()).toEqual(['partial']);
    rerender(<Card totals={{ ...TOTALS, total: 30 }} />);
    expect(pressedState()).toEqual(['paid']);
    expect(document.querySelector('[data-order-remaining]')!.textContent).toBe('0.00');
  });

  it('«دفع بـ» shows only when something is paid: «نقدي» first, «شبكة» on a press', () => {
    render(<Card />);
    expect(paidWith()).toBeNull();
    typePaid('30');
    const group = paidWith()!;
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual(PAID_WITH.map((m) => m.labelKey));
    expect(screen.getByRole('button', { name: 'common.payment_methods.cash' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.network' }));
    expect(values().paymentMethod).toBe('network');
    expect(screen.getByRole('button', { name: 'common.payment_methods.network' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('«عند الاستلام» empties what is paid now; «دفع جزئي» puts the cursor in it; «مدفوع» fills the total', () => {
    render(<Card />);
    typePaid('200');
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.cash_on_delivery' }));
    expect(Number(values().paidAmount)).toBe(0);
    expect(pressedState()).toEqual(['unpaid']);
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.partial' }));
    expect(document.activeElement).toBe(screen.getByLabelText('orders.fit.paid_now'));
    fireEvent.click(screen.getByRole('button', { name: 'orders.pay_state.paid' }));
    expect(Number(values().paidAmount)).toBe(575);
    expect(pressedState()).toEqual(['paid']);
  });

  it('what the order sends is never «partial»: cash or network with money, cash_on_delivery without', () => {
    render(<Card />);
    const sent = () => sentPaymentMethod(Number(values().paidAmount) || 0, values().paymentMethod);
    expect(sent()).toBe('cash_on_delivery');
    typePaid('30');
    expect(sent()).toBe('cash');
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.partial' }));
    expect(sent()).toBe('cash');
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.network' }));
    expect(sent()).toBe('network');
    fireEvent.click(screen.getByRole('button', { name: 'orders.pay_state.paid' }));
    expect(sent()).toBe('network');
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.cash_on_delivery' }));
    expect(sent()).toBe('cash_on_delivery');
    expect(values().paymentMethod).not.toBe('partial');
  });

  // Phase 5, no new scroll: on a 1684x821 window the money column ran 44px over its height with «دفع بـ» showing.
  for (const shape of [{}, { tight: true }]) {
    it(`no heading lines over the two rows; «دفع بـ» joins the paid amount (${JSON.stringify(shape)})`, () => {
      render(<Card {...shape} />);
      typePaid('30');
      const card = document.querySelector('[data-order-money]')!;
      expect(card.textContent).not.toContain('orders.pay_state.label');
      expect(card.textContent).not.toContain('orders.pay_state.paid_with');
      expect(paidWith()).toBeTruthy();
      if (!('tight' in shape)) expect(paidWith()!.parentElement!.contains(screen.getByLabelText('orders.fit.paid_now'))).toBe(true);
    });
  }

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

// seen-full-live-test-2026-12-13-task.md, م5: «المجموع 150.00، الضريبة 19.57، الإجمالي 150.00» did not add up (the price includes tax).
describe('before tax + tax = total', () => {
  const INCLUSIVE = { itemsTotal: 150, discount: 0, subtotal: 130.43, vat: 19.57, total: 150, taxRate: 15, offerDiscount: 0 };
  for (const shape of [{}, { tight: true }]) {
    it(`a price with tax in it: «قبل الضريبة 130.43», «الضريبة (15%) 19.57», «الإجمالي 150.00», and no «المجموع 150» (${JSON.stringify(shape)})`, () => {
      render(<Card totals={INCLUSIVE} {...shape} />);
      const card = document.querySelector('[data-order-money]')!;
      expect(card.textContent).toContain('orders.fit.before_tax 130.43');
      expect(card.textContent).toContain('(15%) 19.57');
      expect(card.textContent).not.toContain('orders.fit.subtotal');
      expect(document.querySelector('[data-order-total]')!.textContent).toBe('150.00');
    });
  }
  it('a price without tax: the same three, the tax added', () => {
    render(<Card />);
    expect(document.querySelector('[data-order-money]')!.textContent).toContain('orders.fit.before_tax 500.00');
    expect(document.querySelector('[data-order-total]')!.textContent).toBe('575.00');
  });
  it('a shop with no tax: «المجموع» as before, no tax line', () => {
    render(<Card totals={{ ...TOTALS, vat: 0, total: 500, taxRate: 0 }} tax={{ enabled: false, vatRatePercentage: 15 }} />);
    const card = document.querySelector('[data-order-money]')!;
    expect(card.textContent).toContain('orders.fit.subtotal 500.00');
    expect(card.textContent).not.toContain('before_tax');
  });
});

// seen-full-live-test-2026-12-13-task.md, ت1 and ت2.
describe('the paid amount and how it is paid', () => {
  it('ت1: the amount fields have no number arrows over the figure', () => {
    render(<Card tight />);
    // A text field (NumberField, seen-order-speed-number-fields-task.md phase 3): no arrows at all.
    for (const id of ['order-paid', 'order-discount']) expect((document.getElementById(id) as HTMLInputElement).type).toBe('text');
  });
  it('ت2: the state on one line, what it was paid with on the line under it', () => {
    render(<Card tight />);
    fireEvent.change(screen.getByLabelText('orders.fit.paid_now'), { target: { value: '50' } });
    const states = document.querySelector('[data-pay-states]')!;
    const withWhat = document.querySelector('[data-paid-with]')!;
    const rows = states.parentElement!;
    expect(rows.hasAttribute('data-pay-rows')).toBe(true);
    expect(rows.className).toContain('flex-col');
    expect(withWhat.parentElement).toBe(rows);
    expect([...rows.children].indexOf(withWhat)).toBe([...rows.children].indexOf(states) + 1);
  });
});

// seen-order-speed-number-fields-task.md, phase 2: the first figure typed in «المدفوع الآن» brings «دفع بـ»;
// the field must stay the same element, with the cursor in it, so the rest of the amount follows.
describe('typing the paid amount keeps the field', () => {
  for (const shape of [{}, { tight: true }, { tight: true, dense: true }]) {
    it(`the same field, still focused, after the first figure (${JSON.stringify(shape)})`, () => {
      render(<Card {...shape} />);
      const before = screen.getByLabelText('orders.fit.paid_now');
      before.focus();
      expect(paidWithAbsent()).toBe(true);
      fireEvent.change(before, { target: { value: '1' } });
      expect(paidWithAbsent()).toBe(false);
      const after = screen.getByLabelText('orders.fit.paid_now');
      expect(after).toBe(before);
      expect(document.activeElement).toBe(before);
      fireEvent.change(after, { target: { value: '150' } });
      expect(values().paidAmount).toBe(150);
    });
  }

  // seen-order-speed-number-fields-task.md, phase 3 (batch 1): NumberField.
  for (const shape of [{}, { tight: true }]) {
    it(`the discount and the paid amount open empty, «0.00» in grey; the form keeps 0 (${JSON.stringify(shape)})`, () => {
      render(<Card {...shape} />);
      for (const label of ['orders.discount_label', 'orders.fit.paid_now']) {
        const input = screen.getByLabelText(label) as HTMLInputElement;
        expect(input.value).toBe('');
        expect(input.placeholder).toBe('0.00');
        expect(input.type).toBe('text');
        expect(input.inputMode).toBe('decimal');
      }
      expect(values()).toMatchObject({ discountAmount: 0, paidAmount: 0 });
    });
  }

  it('٥٠ typed is 50; «مدفوع» fills the total; «غير مدفوع» empties the field', () => {
    render(<Card />);
    const state = () => screen.getByRole('group', { name: 'orders.pay_state.label' });
    const paid = screen.getByLabelText('orders.fit.paid_now') as HTMLInputElement;
    fireEvent.focus(paid);
    fireEvent.change(paid, { target: { value: '٥٠' } });
    expect(paid.value).toBe('50');
    expect(values().paidAmount).toBe(50);
    fireEvent.blur(paid);
    fireEvent.click(state().querySelector('[data-pay-state="paid"]')!);
    expect(paid.value).toBe('575');
    fireEvent.click(state().querySelector('[data-pay-state="unpaid"]')!);
    expect(paid.value).toBe('');
    expect(values().paidAmount).toBe(0);
  });

  it('cleared, the form keeps 0', () => {
    render(<Card />);
    const paid = screen.getByLabelText('orders.fit.paid_now') as HTMLInputElement;
    fireEvent.focus(paid);
    fireEvent.change(paid, { target: { value: '120' } });
    fireEvent.change(paid, { target: { value: '' } });
    fireEvent.blur(paid);
    expect(paid.value).toBe('');
    expect(values().paidAmount).toBe(0);
  });
});
function paidWithAbsent() { return !document.querySelector('[data-paid-with]'); }

// golden 23 on 0098c77a: on a short page («نقدي + شبكة» showing, the notes in one line under it) the card is 6px inside, not 8.
describe('the money card on a short page', () => {
  it('6px inside when snug on a short page; 8 otherwise', () => {
    render(<OrderFit.Provider value={{ compact: true }}><Card snug /></OrderFit.Provider>);
    expect(document.querySelector('[data-order-money]')!.className).toMatch(/(^| )p-1\.5( |$)/);
    cleanup();
    render(<Card snug />);
    expect(document.querySelector('[data-order-money]')!.className).toMatch(/(^| )p-2( |$)/);
  });

  // golden 23 on 6f6fa5a7: a 360x640 phone's «الدفع» with the whole order was 5px over in its one line.
  it('its rows 4px apart when snug on a short page; 6 otherwise', () => {
    render(<OrderFit.Provider value={{ compact: true }}><Card snug /></OrderFit.Provider>);
    expect(document.querySelector('[data-order-money]')!.className).toMatch(/(^| )gap-1( |$)/);
    cleanup();
    render(<Card snug />);
    expect(document.querySelector('[data-order-money]')!.className).toMatch(/(^| )gap-1\.5( |$)/);
  });
});
