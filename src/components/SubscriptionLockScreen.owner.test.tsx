// @vitest-environment jsdom
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import '../i18n/config';
import i18n from 'i18next';

// seen-state-screens-task.md: the locked shop's screen, the owner's and the employee's.
const m = vi.hoisted(() => ({
  tables: {} as Record<string, any[]>, online: vi.fn(), exportData: vi.fn(async () => undefined), print: vi.fn(() => true), whatsapp: vi.fn(), logout: vi.fn(),
}));
vi.mock('../lib/supabase/client', () => {
  const from = (table: string) => {
    const rows = () => m.tables[table] ?? [];
    const q: any = { then: (ok: any, no: any) => Promise.resolve({ data: rows(), error: null, count: rows().length }).then(ok, no) };
    for (const k of ['select', 'eq', 'order', 'limit', 'in', 'or', 'gte']) q[k] = () => q;
    q.maybeSingle = async () => ({ data: rows()[0] ?? null, error: null });
    return q;
  };
  return { supabase: { from, rpc: vi.fn(), auth: { getSession: async () => ({ data: { session: null } }) } } };
});
vi.mock('../services/billingService', async (real) => ({ ...(await real<object>()), onlinePaymentOn: m.online }));
vi.mock('../services/tenantExportService', () => ({ exportTenantData: m.exportData }));
vi.mock('../utils/whatsapp', async (real) => ({ ...(await real<object>()), openWhatsApp: m.whatsapp }));
vi.mock('../lib/subscriptionReceipt', async (real) => ({ ...(await real<object>()), printSubscriptionReceipt: m.print }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }) }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('../hooks/useSetupState', () => ({ useSetupState: () => ({ setupPending: false }) }));

import SubscriptionLockScreen from './SubscriptionLockScreen';

configure({ asyncUtilTimeout: 5000 });
const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const shop = (over = {}) => ({ id: 't1', name: 'محل السعد', owner_uid: 'owner', plan_id: 'basic', status: 'active', subscription_status: 'locked', is_trial: false, subscription_end_date: at(-10), purge_at: at(43), ...over });
const open = (userId = 'owner', path = '/orders') => {
  const tenant = m.tables.tenants[0];
  window.history.replaceState(null, '', path);
  return render(<MemoryRouter initialEntries={[path]}><SubscriptionLockScreen tenant={tenant} userId={userId} userEmail="o@example.com" dir="rtl" onLogout={m.logout} /></MemoryRouter>);
};
const sceneName = () => document.querySelector('[data-state-scene]')?.getAttribute('data-state-scene');
const PAY = { name: 'ادفع وافتح المحل' };

// Loaded on its own (lazy): its first load is not what is measured here.
beforeAll(async () => { await import('./BillingSettings'); }, 30_000);
beforeEach(async () => {
  await i18n.changeLanguage('ar');
  vi.clearAllMocks();
  m.online.mockResolvedValue(true);
  m.tables = {
    tenants: [shop()], plans: [{ id: 'free', name: 'الباقة المجانية', price: 0, billing_period: 'year' }, { id: 'basic', name: 'الخطة الأساسية', price: 777, billing_period: 'year', features: [] }],
    saas_subscription_payments: [{ id: 'p1', receipt_number: 'SUB-000018', plan_name: 'الخطة الأساسية', amount: 777, payment_method: 'online', reference: null, period_start: at(-375), period_end: at(-10), created_at: at(-375) }],
    subscription_requests: [], staff: [{}], billing_payments: [], saas_settings: [],
  };
});
afterEach(cleanup);

it('the owner: one title, the price of the shop\'s own plan, the keep date, and one main button that opens the pay page', async () => {
  open();
  const pay = await screen.findByRole('button', PAY);
  expect(sceneName()).toBe('locked');
  expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['محلك مقفل لين تجدد']);
  expect(document.body.textContent).toContain('777');
  expect(document.body.textContent).toMatch(/بياناتك محفوظة حتى .*20\d\d/);
  expect(document.body.textContent).toContain('تُحذف نهائياً خلال 30 يوماً');
  expect(document.querySelectorAll('[data-main-action]')).toHaveLength(1);
  await waitFor(() => expect(document.body.textContent).toContain('ادفع أونلاين ويفتح المحل مباشرة'));
  fireEvent.click(pay);
  expect(await screen.findByRole('button', { name: 'ادفع الآن' })).toBeTruthy();
});

it('nothing the owner had is lost: export, support, refund policy, payments and invoices, deletion, sign out', async () => {
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'تصدير بيانات المحل' }));
  await waitFor(() => expect(m.exportData).toHaveBeenCalledWith('t1', 'محل السعد'));
  fireEvent.click(screen.getByRole('button', { name: 'تواصل مع الدعم' }));
  expect(m.whatsapp).toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'سياسة الاسترجاع' }).getAttribute('href')).toBe('/refund');
  expect(screen.getByRole('link', { name: 'طلب حذف بيانات المحل' }).getAttribute('href')).toMatch(/^mailto:info@seentech\.io/);
  fireEvent.click(screen.getByRole('button', { name: 'تسجيل الخروج من الحساب' }));
  expect(m.logout).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'المدفوعات والفواتير' }));
  fireEvent.click((await screen.findAllByRole('button', { name: /SUB-000018/ }))[0]);
  expect(m.print).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /رجوع/ }));
  expect(await screen.findByRole('button', PAY)).toBeTruthy();
});

it('no online payment: it is not promised; no keep date: no box', async () => {
  m.online.mockResolvedValue(false);
  m.tables.tenants = [shop({ purge_at: null })];
  open();
  await screen.findByRole('button', PAY);
  await waitFor(() => expect(m.online).toHaveBeenCalled());
  expect(document.body.textContent).not.toContain('ادفع أونلاين');
  expect(document.body.textContent).not.toContain('محفوظة حتى');
});

it('a transfer under review: it arrived, and paying online is a second link, not the main button', async () => {
  m.tables.subscription_requests = [{ id: 'r', tenant_id: 't1', status: 'pending', amount: 777, original_amount: 777, discount_amount: 0, created_at: at(-1) }];
  open();
  expect(await screen.findByRole('heading', { level: 1, name: 'وصلنا إثبات تحويلك' })).toBeTruthy();
  await waitFor(() => expect(sceneName()).toBe('held'));
  const online = await screen.findByRole('button', { name: 'ادفع أونلاين' });
  expect(online.hasAttribute('data-main-action')).toBe(false);
  expect(screen.queryByRole('button', PAY)).toBeNull();
});

it('the employee: no price, no pay button, no export', async () => {
  open('cashier');
  expect(sceneName()).toBe('staff');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('المحل مقفل لين يتجدد الاشتراك');
  expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeTruthy();
  for (const word of ['777', 'ادفع', 'تصدير', 'طلب حذف', 'المدفوعات']) expect(document.querySelector('[data-state-panel]')!.textContent).not.toContain(word);
});

it('a page that could not be read says so, with a way to read it again', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const row = m.tables.tenants[0];
  open();
  cleanup();
  m.tables.tenants = [row];
  const first = m.tables.tenants;
  m.tables.tenants = [];
  render(<MemoryRouter><SubscriptionLockScreen tenant={row} userId="owner" dir="rtl" onLogout={m.logout} /></MemoryRouter>);
  const again = await screen.findByRole('button', { name: 'جرّب مرة ثانية' });
  m.tables.tenants = first;
  fireEvent.click(again);
  expect(await screen.findByRole('button', PAY)).toBeTruthy();
  quiet.mockRestore();
});
