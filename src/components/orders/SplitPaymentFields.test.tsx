// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => ({
      'common.payment_methods.cash': 'نقدي',
      'common.payment_methods.network': 'شبكة',
      'orders.split.all_cash': 'كله نقدي',
      'orders.split.all_network': 'كله شبكة',
    } as Record<string, string>)[k] ?? (k === 'orders.split.total' ? `المجموع ${o?.amount} ✓` : k),
  }),
}));

import { SplitPaymentFields } from './SplitPaymentFields';

afterEach(cleanup);

// seen-split-payment-task.md, phase 2 (b): two fields, «نقدي» and «شبكة»; type one and the other is the rest.
function Harness({ amount, start = 0, tight, tone, onCash }: { amount: number; start?: number; tight?: boolean; tone?: 'plain' | 'onBrand'; onCash?: (n: number) => void }) {
  const [cash, setCash] = useState(start);
  return <SplitPaymentFields amount={amount} cash={cash} onCash={(n) => { setCash(n); onCash?.(n); }} idPrefix="t" tight={tight} tone={tone} autoFocus />;
}
const cashField = () => screen.getByLabelText('نقدي') as HTMLInputElement;
const networkField = () => screen.getByLabelText('شبكة') as HTMLInputElement;

describe('SplitPaymentFields', () => {
  it('575: 200 typed in cash makes the network 375', () => {
    render(<Harness amount={575} />);
    fireEvent.change(cashField(), { target: { value: '200' } });
    expect(networkField().value).toBe('375');
    expect(screen.getByRole('status').textContent).toBe('المجموع 575.00 ✓');
  });

  it('typed in the network, the cash is worked out (375: 300 network makes 75 cash)', () => {
    const onCash = vi.fn();
    render(<Harness amount={375} onCash={onCash} />);
    fireEvent.change(networkField(), { target: { value: '300' } });
    expect(onCash).toHaveBeenLastCalledWith(75);
    expect(cashField().value).toBe('75');
  });

  it('Arabic digits and the Arabic decimal point', () => {
    render(<Harness amount={575} />);
    fireEvent.change(cashField(), { target: { value: '٢٠٠٫٥' } });
    expect(networkField().value).toBe('374.5');
  });

  it('a part above the amount is held to it', () => {
    const onCash = vi.fn();
    render(<Harness amount={150} onCash={onCash} />);
    fireEvent.change(cashField(), { target: { value: '700' } });
    expect(onCash).toHaveBeenLastCalledWith(150);
    expect(cashField().value).toBe('150');
    expect(networkField().value).toBe('');
  });

  it('a part of zero says it is an ordinary payment', () => {
    render(<Harness amount={150} start={150} />);
    expect(screen.getByRole('status').textContent).toBe('كله نقدي');
    cleanup();
    render(<Harness amount={150} start={0} />);
    expect(screen.getByRole('status').textContent).toBe('كله شبكة');
  });

  it('the amount changes: the cash stays, the network is worked out again', () => {
    const { rerender } = render(<SplitPaymentFields amount={575} cash={200} onCash={() => {}} idPrefix="t" />);
    rerender(<SplitPaymentFields amount={400} cash={200} onCash={() => {}} idPrefix="t" />);
    expect(cashField().value).toBe('200');
    expect(networkField().value).toBe('200');
  });

  it('chosen, the cursor goes to the cash field', () => {
    render(<Harness amount={575} />);
    expect(document.activeElement).toBe(cashField());
  });

  it('tight: the names are inside the fields, and they stay labelled', () => {
    render(<Harness amount={575} tight />);
    expect(cashField().closest('[data-split-field]')?.textContent).toContain('نقدي');
    expect(networkField().closest('[data-split-field]')?.textContent).toContain('شبكة');
  });
  // The shots: focused, the global keyboard ring drew a second box inside the field's own and pushed «نقدي» against
  // the edge. The field's box shows the focus (focus-within); the number inside draws none of its own.
  for (const shape of [{ tight: true, tone: 'onBrand' as const }, { tight: false, tone: 'plain' as const }]) {
    it(`focused: one ring, the field's own (${JSON.stringify(shape)})`, () => {
      render(<Harness amount={575} {...shape} />);
      for (const input of [cashField(), networkField()]) {
        expect(input.className).toContain('focus-visible:shadow-none');
        const box = input.closest('[data-split-field]')!;
        const ringed = box.className.includes('focus-within:ring-2') ? box : box.querySelector('[class*="focus-within:ring-2"]');
        expect(ringed, 'the box rings when the number inside is focused').toBeTruthy();
      }
    });
  }
});
