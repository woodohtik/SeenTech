// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.amount ? `${k} ${o.amount}` : k) }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));
vi.mock('../../offers/OffersSummary', () => ({ default: () => <div data-testid="offers" /> }));

import { OrderMoneyCard } from './OrderMoneyCard';
import { PAID_WITH } from './paymentMethods';
import { sentPaymentMethod } from '../../../utils/paymentStatus';

afterEach(cleanup);

// seen-split-payment-task.md, phase 2 (c): «نقدي + شبكة» beside «نقدي» and «شبكة» in the new order.
const TOTALS = { itemsTotal: 500, discount: 0, subtotal: 500, vat: 75, total: 575, taxRate: 15, offerDiscount: 0 };
const OFFERS = { lineDiscounts: [], applied: [], total: 0, removed: [], nudges: [] } as any;
let values: () => any = () => ({});

function Card(props: Partial<React.ComponentProps<typeof OrderMoneyCard>>) {
  const { control, getValues, watch, setValue } = useForm<any>({ defaultValues: { discountAmount: 0, paidAmount: 0, paidCash: 0, paymentMethod: 'cash' } });
  values = getValues;
  return (
    <OrderMoneyCard totals={TOTALS} tax={{ enabled: true, vatRatePercentage: 15 }} offers={OFFERS} onToggleOffer={() => {}} canDiscount
      control={control} paymentMethod={watch('paymentMethod')} onPaymentMethod={(id) => setValue('paymentMethod', id)} paidAmount={Number(watch('paidAmount')) || 0}
      onPaidAmount={(n) => setValue('paidAmount', n)} paidCash={Number(watch('paidCash')) || 0} onPaidCash={(n) => setValue('paidCash', n)} {...props} />
  );
}
const paid = () => screen.getByLabelText('orders.fit.paid_now') as HTMLInputElement;
const cash = () => screen.getByLabelText('common.payment_methods.cash') as HTMLInputElement;
const network = () => screen.getByLabelText('common.payment_methods.network') as HTMLInputElement;
const splitShown = () => document.querySelector('[data-split-payment]') !== null;

describe('the new order: «نقدي + شبكة»', () => {
  it('a third way to pay, after «نقدي» and «شبكة»', () => {
    expect(PAID_WITH.map((m) => m.id)).toEqual(['cash', 'network', 'split']);
  });

  for (const shape of [{}, { tight: true }, { tight: true, dense: true }]) {
    it(`575: «مدفوع», then «نقدي + شبكة», then 200 typed: the network is 375 by itself (${JSON.stringify(shape)})`, () => {
      render(<Card {...shape} />);
      fireEvent.click(screen.getByRole('button', { name: 'orders.pay_state.paid' }));
      expect(splitShown()).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.split' }));
      expect(values().paymentMethod).toBe('split');
      expect(document.activeElement).toBe(cash());
      const before = cash();
      fireEvent.change(before, { target: { value: '2' } });
      fireEvent.change(cash(), { target: { value: '200' } });
      // A whole figure typed without the cursor leaving (the focus fix of seen-order-speed-number-fields-task.md).
      expect(cash()).toBe(before);
      expect(document.activeElement).toBe(before);
      expect(network().value).toBe('375');
      expect(values().paidCash).toBe(200);
      expect(sentPaymentMethod(Number(values().paidAmount), values().paymentMethod, Number(values().paidCash))).toBe('network');
    });
  }

  it('tight: each field\'s name is inside it', () => {
    render(<Card tight />);
    fireEvent.click(screen.getByRole('button', { name: 'orders.pay_state.paid' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.split' }));
    expect(cash().closest('[data-split-field]')?.querySelector('label')?.textContent).toBe('common.payment_methods.cash');
    expect(cash().closest('[data-split-field]')?.className).toContain('h-11');
  });

  it('the paid amount changes: the cash stays and the network follows; the paid field is the same field', () => {
    render(<Card />);
    fireEvent.change(paid(), { target: { value: '300' } });
    const field = paid();
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.split' }));
    fireEvent.change(cash(), { target: { value: '200' } });
    fireEvent.change(paid(), { target: { value: '250' } });
    expect(paid()).toBe(field);
    expect(cash().value).toBe('200');
    expect(network().value).toBe('50');
  });

  it('«مدفوع» fills the total and keeps the cash; «عند الاستلام» empties it all', () => {
    render(<Card />);
    fireEvent.change(paid(), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.split' }));
    fireEvent.change(cash(), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: 'orders.pay_state.paid' }));
    expect(Number(values().paidAmount)).toBe(575);
    expect(cash().value).toBe('60');
    expect(network().value).toBe('515');
    fireEvent.click(screen.getByRole('button', { name: 'common.payment_methods.cash_on_delivery' }));
    expect(Number(values().paidAmount)).toBe(0);
    expect(Number(values().paidCash)).toBe(0);
    expect(splitShown()).toBe(false);
  });
});
