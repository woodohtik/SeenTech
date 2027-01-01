// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../../i18n/config';
import i18n from 'i18next';

// seen-moyasar-payments-task.md, phase 4: the page says «paid» on the server's word only.
const state = vi.hoisted(() => ({ user: { id: 'u' } as { id: string } | null, read: vi.fn(), print: vi.fn(() => true) }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock('../../services/billingService', () => {
  class BillingRefused extends Error { constructor(readonly reason: string, readonly status: number) { super(reason); } }
  return { BillingRefused, readPayment: state.read };
});
vi.mock('../../lib/supabase/client', () => {
  const q: any = { maybeSingle: async () => ({ data: { id: 'p', receipt_number: 'SUB-1', amount: 999, plan_name: 'Basic', payment_method: 'online', created_at: '2027-01-01T00:00:00Z', period_start: null, period_end: null, reference: null }, error: null }) };
  q.select = q.eq = () => q;
  return { supabase: { from: () => q } };
});
vi.mock('../../lib/subscriptionReceipt', async (real) => ({ ...(await real<object>()), printSubscriptionReceipt: state.print }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
import { BillingRefused } from '../../services/billingService';
import BillingResultPage, { resultView } from './BillingResultPage';

const result = (over = {}) => ({ id: 'r', status: 'pending', applied: false, checked: true, amount: 999, planName: 'Basic', paidAt: null, receiptNumber: null, periodEnd: null, reference: null, payUrl: null, ...over }) as any;
const page = () => render(<MemoryRouter initialEntries={['/billing/result?ref=r&status=paid']}><BillingResultPage /></MemoryRouter>);
beforeEach(async () => { await i18n.changeLanguage('ar'); state.user = { id: 'u' }; state.read.mockReset(); });
afterEach(cleanup);

it('each end has its own view', () => {
  expect(resultView(null)).toBe('checking');
  expect(resultView(result({ status: 'paid', applied: true }))).toBe('paid');
  expect(resultView(result({ status: 'paid' }))).toBe('held');
  expect(resultView(result({ status: 'refunded', applied: true }))).toBe('refunded');
  expect(['failed', 'expired', 'cancelled'].map((status) => resultView(result({ status })))).toEqual(['not_done', 'not_done', 'not_done']);
});

it('the address says paid and the server does not: still checking', async () => {
  state.read.mockResolvedValue(result());
  page();
  expect(await screen.findByText('نتأكد من الدفع')).toBeTruthy();
  expect(screen.queryByText('تم الدفع')).toBeNull();
});

it('paid: the invoice and the new end', async () => {
  state.read.mockResolvedValue(result({ status: 'paid', applied: true, receiptNumber: 'SUB-000009', paidAt: '2026-12-31T00:00:00Z', periodEnd: '2027-12-31T00:00:00Z' }));
  page();
  expect(await screen.findByText('تم الدفع')).toBeTruthy();
  expect(screen.getByText('SUB-000009')).toBeTruthy();
  expect(document.body.textContent).toContain('رقم الفاتورة');
  expect(document.body.textContent).not.toContain('إيصال');
});

it('declined: try again on the same link', async () => {
  state.read.mockResolvedValue(result({ status: 'failed', payUrl: 'https://pay.example/1' }));
  page();
  expect(await screen.findByRole('button', { name: 'جرّب مرة ثانية' })).toBeTruthy();
});

it('signed out, or another shop\'s payment', async () => {
  state.user = null;
  page();
  expect(screen.getByRole('button', { name: 'تسجيل الدخول' })).toBeTruthy();
  expect(state.read).not.toHaveBeenCalled();
  cleanup();
  state.user = { id: 'u' };
  state.read.mockRejectedValue(new BillingRefused('not_found', 404));
  page();
  expect(await screen.findByText('ما لقينا هذي الدفعة')).toBeTruthy();
});

// seen-state-screens-task.md: every end of a payment has its scene, one title and one main button.
const at = () => document.querySelector('[data-state-scene]')?.getAttribute('data-state-scene');
it.each([
  ['paid', { status: 'paid', applied: true, receiptNumber: 'SUB-1' }, 'محلك مفتوح', 'افتح المحل'],
  ['not_done', { status: 'failed', payUrl: 'https://pay.example/1' }, 'ما اكتمل الدفع', 'جرّب مرة ثانية'],
  ['held', { status: 'paid' }, 'وصل المبلغ', 'تواصل مع الدعم'],
  ['refunded', { status: 'refunded' }, 'رجع المبلغ', 'صفحة الاشتراك'],
])('%s', async (view, over, title, button) => {
  state.read.mockResolvedValue(result(over));
  page();
  expect(at()).toBe('checking');
  expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy();
  expect(at()).toBe(view);
  expect(document.querySelector(`[data-billing-result="${view}"]`)).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain(title);
  expect([...document.querySelectorAll('[data-main-action]')].map((b) => b.textContent)).toEqual([button]);
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
});
it('checking, signed out and not found keep their words, each in its scene', async () => {
  state.read.mockResolvedValue(result());
  page();
  expect(await screen.findByRole('button', { name: 'تأكد مرة ثانية' })).toBeTruthy();
  expect(at()).toBe('checking');
  cleanup();
  state.user = null;
  page();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('سجّل دخولك');
  expect(at()).toBe('account');
  cleanup();
  state.user = { id: 'u' };
  state.read.mockRejectedValue(new BillingRefused('not_found', 404));
  page();
  await screen.findByText('ما لقينا هذي الدفعة');
  expect(at()).toBe('account');
});
it('paid: the invoice prints from here', async () => {
  state.read.mockResolvedValue(result({ status: 'paid', applied: true, receiptNumber: 'SUB-1' }));
  page();
  fireEvent.click(await screen.findByRole('button', { name: 'اطبع الفاتورة' }));
  expect(state.print).toHaveBeenCalledTimes(1);
});
