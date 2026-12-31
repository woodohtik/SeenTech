// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../../i18n/config';
import i18n from 'i18next';

// seen-moyasar-payments-task.md, phase 3.
const service = vi.hoisted(() => ({ on: vi.fn(), checkout: vi.fn() }));
vi.mock('../../services/billingService', () => {
  class BillingRefused extends Error { constructor(readonly reason: string, readonly status: number) { super(reason); } }
  return { BillingRefused, onlinePaymentOn: service.on, startCheckout: service.checkout };
});
import { BillingRefused } from '../../services/billingService';
import OnlinePayCard, { endAfterPaying, onlinePlans } from './OnlinePayCard';

const plans = [
  { id: 'free', name: 'Free', price: 0, billing_period: 'year' },
  { id: 'monthly', name: 'Monthly', price: 99, billing_period: 'month' },
  { id: 'basic', name: 'Basic', price: 999, billing_period: 'year' },
];
const card = (over = {}) => render(<OnlinePayCard plans={plans} tenant={{ plan_id: 'free' }} transferPending={false} {...over} />);
beforeEach(async () => { await i18n.changeLanguage('ar'); service.on.mockResolvedValue(true); service.checkout.mockReset(); });
afterEach(cleanup);

it('offers the yearly paid plans only, the shop\'s own first', () => {
  expect(onlinePlans(plans, 'free').map((p) => p.id)).toEqual(['basic']);
  expect(onlinePlans([...plans, { id: 'pro', name: 'Pro', price: 1999, billing_period: 'year' }], 'pro').map((p) => p.id)).toEqual(['pro', 'basic']);
});

it('a year from the later of today and the current end', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  expect(endAfterPaying('2027-02-01T00:00:00Z', now).toISOString().slice(0, 10)).toBe('2028-02-01');
  expect(endAfterPaying('2026-01-01T00:00:00Z', now).toISOString().slice(0, 10)).toBe('2027-12-31');
  expect(endAfterPaying(null, now).toISOString().slice(0, 10)).toBe('2027-12-31');
});

it('without the keys: nothing, and the transfer stays the way to pay', async () => {
  service.on.mockResolvedValue(false);
  const { container } = card();
  await waitFor(() => expect(service.on).toHaveBeenCalled());
  expect(container.innerHTML).toBe('');
});

it('says before paying: no coupon, the commitment, and a transfer under review', async () => {
  card({ transferPending: true });
  expect(await screen.findByText(/كود الخصم ما يشتغل/)).toBeTruthy();
  expect(screen.getByTestId('subscription-commitment')).toBeTruthy();
  expect(screen.getByText(/طلب تحويل قيد المراجعة/)).toBeTruthy();
});

it('sends the plan\'s code only, and goes to Moyasar\'s page', async () => {
  service.checkout.mockResolvedValue({ id: 'x', url: 'https://pay.example/1' });
  const go = vi.fn();
  card({ go });
  fireEvent.click(await screen.findByRole('button', { name: 'ادفع الآن' }));
  await waitFor(() => expect(go).toHaveBeenCalledWith('https://pay.example/1'));
  expect(service.checkout).toHaveBeenCalledWith('basic');
});

it('a refusal is a sentence, never a code', async () => {
  service.checkout.mockRejectedValue(new BillingRefused('something_new', 500));
  card();
  fireEvent.click(await screen.findByRole('button', { name: 'ادفع الآن' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/ما قدرنا نفتح صفحة الدفع/);
});
