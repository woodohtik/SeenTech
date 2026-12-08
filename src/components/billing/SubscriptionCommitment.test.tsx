// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// seen-legal-final-decisions-2026-12-07.md, phase 2 item 6: the subscription
// screen shows the price with its term, no tax line, the refund policy's link,
// and the final texts' line above the confirm button.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount} ريال</span> }));

import SubscriptionConfirmFooter, { PlanTerm, planTermText } from './SubscriptionCommitment';
import { REFUND_GUARANTEE_DAYS } from '../../legal/refundTerms';

afterEach(cleanup);
const mount = (over: Partial<React.ComponentProps<typeof SubscriptionConfirmFooter>> = {}) =>
  render(<form onSubmit={(e) => e.preventDefault()}><SubscriptionConfirmFooter amount={999} period="year" submitting={false} disabled={false} onCancel={() => {}} {...over} /></form>);

describe('the line above the confirm button', () => {
  it('is the founder\'s text, with the amount and the term', () => {
    mount();
    expect(screen.getByTestId('subscription-commitment').textContent)
      .toBe('بتأكيد الطلب تلتزم بدفع 999 ريال عن سنة. الاشتراك لا يتجدد تلقائياً. لك ضمان استرجاع 30 يوماً. سياسة الاسترجاع');
    expect(REFUND_GUARANTEE_DAYS).toBe(30);
  });

  it('a monthly plan says a month', () => {
    mount({ period: 'month', amount: 99 });
    expect(screen.getByTestId('subscription-commitment').textContent).toContain('بدفع 99 ريال عن شهر.');
  });

  it('«سياسة الاسترجاع» opens the refund policy, in a new tab so the request is not lost', () => {
    mount();
    const link = screen.getByRole('link', { name: 'سياسة الاسترجاع' });
    expect(link.getAttribute('href')).toBe('/refund');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('comes before the confirm button, which keeps its place and its disabling', () => {
    mount({ disabled: true });
    const line = screen.getByTestId('subscription-commitment');
    const submit = screen.getByRole('button', { name: 'billing.modal_submit' }) as HTMLButtonElement;
    expect(line.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(submit.type).toBe('submit');
    expect(submit.disabled).toBe(true);
  });

  it('«إلغاء» cancels', () => {
    const onCancel = vi.fn();
    mount({ onCancel });
    fireEvent.click(screen.getByRole('button', { name: 'billing.modal_cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('a plan with no price commits to no payment', () => {
    mount({ amount: 0 });
    expect(screen.queryByTestId('subscription-commitment')).toBeNull();
  });
});

describe('the price with its term', () => {
  it('a year unless the plan says a month, as the activation counts it', () => {
    expect(planTermText('year', 'ar')).toBe('سنة');
    expect(planTermText(null, 'ar')).toBe('سنة');
    expect(planTermText('month', 'ar')).toBe('شهر');
    expect(planTermText('month', 'en')).toBe('month');
    render(<PlanTerm period="year" />);
    expect(document.body.textContent).toBe(' / سنة');
  });

  it('every price on the subscription page carries its term, and the page has no tax line', () => {
    const page = readFileSync('src/components/BillingSettings.tsx', 'utf8');
    const prices = page.match(/<PriceDisplay amount=\{(?:currentPlan|plan|p)\.price\} \/>/g) || [];
    expect(prices.length).toBe(3);
    expect((page.match(/<PlanTerm period=/g) || []).length).toBe(3);
    expect(page).not.toMatch(/billing\.[a-z_.]*(vat|tax)|ضريبة/i);
    expect(page).toContain('<SubscriptionConfirmFooter');
    for (const lang of ['ar', 'en', 'ur']) {
      const billing = JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).billing;
      expect(Object.keys(billing).filter((k) => /vat/i.test(k)), lang).toEqual([]);
    }
  });
});
