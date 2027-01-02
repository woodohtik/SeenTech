// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../../i18n/config';
import i18n from 'i18next';

// seen-moyasar-payments-task.md, phase 4: the page says «paid» on the server's word only.
const state = vi.hoisted(() => ({ user: { id: 'u' } as { id: string } | null, read: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock('../../services/billingService', () => {
  class BillingRefused extends Error { constructor(readonly reason: string, readonly status: number) { super(reason); } }
  return { BillingRefused, readPayment: state.read };
});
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
