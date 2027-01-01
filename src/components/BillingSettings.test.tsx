// @vitest-environment jsdom
import React from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n/config';
import i18n from 'i18next';

// seen-subscription-page-redesign-task.md. Phase 1 (the first two groups): what the page did before the redesign, still so.
// Then its states, the trial, and the pay page.
const m = vi.hoisted(() => ({
  tables: {} as Record<string, any[]>, rpc: vi.fn(), online: vi.fn(), checkout: vi.fn(), print: vi.fn(() => true), exportData: vi.fn(async () => undefined),
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }, user: { id: 'owner' }, setupPending: false,
}));
vi.mock('../lib/supabase/client', () => {
  const from = (table: string) => {
    const rows = () => m.tables[table] ?? [];
    const q: any = { then: (ok: any, no: any) => Promise.resolve({ data: rows(), error: null, count: rows().length }).then(ok, no) };
    for (const k of ['select', 'eq', 'order', 'limit', 'in', 'or', 'gte']) q[k] = () => q;
    q.maybeSingle = async () => ({ data: rows()[0] ?? null, error: null });
    return q;
  };
  return { supabase: { from, rpc: m.rpc, auth: { getSession: async () => ({ data: { session: null } }) } } };
});
vi.mock('../services/billingService', async (real) => ({ ...(await real<object>()), onlinePaymentOn: m.online, startCheckout: m.checkout }));
vi.mock('../services/tenantExportService', () => ({ exportTenantData: m.exportData }));
vi.mock('../lib/subscriptionReceipt', async (real) => ({ ...(await real<object>()), printSubscriptionReceipt: m.print }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => m.toast }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: m.user }) }));
vi.mock('../hooks/useSetupState', () => ({ useSetupState: () => ({ setupPending: m.setupPending }) }));

import BillingSettings from './BillingSettings';

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const BASIC = { id: 'basic', name: 'الخطة الأساسية', price: 999, billing_period: 'year', features: ['إدارة العملاء'], max_staff: 5, is_active: true };
const FREE = { id: 'free', name: 'الباقة المجانية', price: 0, billing_period: 'year', features: [], max_staff: 2, is_active: true };
const RECEIPT = { id: 'p1', receipt_number: 'SUB-000018', plan_name: 'الخطة الأساسية', amount: 999, payment_method: 'cash', reference: null, period_start: at(-200), period_end: at(165), created_at: at(-200) };
const shop = (over = {}) => ({ id: 't1', name: 'محل', owner_uid: 'owner', owner_email: 'o@example.com', plan_id: 'basic', status: 'active', subscription_status: 'active', is_trial: false, subscription_end_date: at(165), ...over });

const Where = () => <output data-testid="where">{useLocation().search}</output>;
const open = (path = '/settings?tab=billing') => render(<MemoryRouter initialEntries={[path]}><BillingSettings tenantId="t1" /><Where /></MemoryRouter>);
const primary = () => screen.getAllByRole('button').filter((b) => b.className.split(' ').includes('bg-brand')).map((b) => b.textContent);
const card = async (kind: string) => { await waitFor(() => expect(document.querySelector(`[data-subscription="${kind}"]`)).toBeTruthy()); return document.querySelector(`[data-subscription="${kind}"]`)!; };
/** From the subscription page to the transfer's fields. */
const toTransfer = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'جدّد الاشتراك' }));
  await screen.findByRole('radio', { name: /تحويل بنكي/ });
};
const SEND = 'أرسل إثبات التحويل';
const refField = () => screen.getByLabelText(/رقم الحوالة/);
const couponField = () => screen.getByLabelText(/كود الخصم/);

beforeEach(async () => {
  await i18n.changeLanguage('ar');
  vi.clearAllMocks();
  m.user = { id: 'owner' };
  m.setupPending = false;
  m.online.mockResolvedValue(false);
  m.print.mockReturnValue(true);
  m.tables = {
    tenants: [shop()], plans: [FREE, BASIC], saas_subscription_payments: [RECEIPT], subscription_requests: [], staff: [{}, {}, {}], billing_payments: [],
    saas_settings: [{ value: { bankName: 'بنك الاختبار', accountHolder: 'شركة سين', iban: 'SA0000000000000000000000' } }],
  };
  m.rpc.mockImplementation(async (name: string) => (name === 'preview_coupon'
    ? { data: [{ discount_amount: 100, final_amount: 899 }], error: null }
    : { data: [{ id: 'r1', amount: 899, discount_amount: 100, original_amount: 999 }], error: null }));
});
afterEach(cleanup);

describe('the bank transfer', () => {
  it('is sent with the reference and the coupon, for the plan, as a bank transfer', async () => {
    open();
    await toTransfer();
    fireEvent.change(refField(), { target: { value: ' FT-1 ' } });
    fireEvent.change(couponField(), { target: { value: ' OFF-1 ' } });
    fireEvent.click(screen.getByRole('button', { name: SEND }));
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith('create_subscription_request', {
      p_tenant_id: 't1', p_plan_id: 'basic', p_payment_method: 'bank_transfer', p_proof_url: null, p_reference_no: 'FT-1', p_notes: null,
      p_coupon_code: 'OFF-1', p_tenant_name: 'محل', p_tenant_email: 'o@example.com',
    }));
  });

  it('carries the attached proof', async () => {
    const { container } = open();
    await toTransfer();
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'proof.png', { type: 'image/png' })] } });
    expect(await screen.findByText('proof.png')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: SEND }));
    await waitFor(() => expect(m.rpc.mock.calls[0]?.[1].p_proof_url).toMatch(/^data:image\/png;base64,/));
  });

  it('without a proof or a reference it is not sent, and says why', async () => {
    open();
    await toTransfer();
    fireEvent.click(screen.getByRole('button', { name: SEND }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledWith(expect.stringContaining('رقم المرجع')));
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it('a file over 5 MB is refused', async () => {
    const { container } = open();
    await toTransfer();
    const big = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [big] } });
    expect(m.toast.error).toHaveBeenCalled();
    expect(screen.queryByText('big.png')).toBeNull();
  });

  it('a checked coupon shows the price after it, and Enter in the field checks instead of sending', async () => {
    open();
    await toTransfer();
    fireEvent.change(couponField(), { target: { value: 'OFF-1' } });
    fireEvent.keyDown(couponField(), { key: 'Enter' });
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith('preview_coupon', { p_code: 'OFF-1', p_tenant_id: 't1', p_plan_id: 'basic' }));
    await waitFor(() => expect(screen.getByTestId('pay-amount').textContent).toContain('899'));
    expect(m.rpc.mock.calls.map((c) => c[0])).toEqual(['preview_coupon']);
    expect(screen.getByTestId('subscription-commitment').textContent).toContain('899');
  });

  it('with no bank details saved, it cannot be sent', async () => {
    m.tables.saas_settings = [];
    open();
    await toTransfer();
    expect((screen.getByRole('button', { name: SEND }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the rest of the page', () => {
  it('an invoice opens from its payment; an old way of paying keeps its name', async () => {
    open();
    fireEvent.click((await screen.findAllByRole('button', { name: 'الفاتورة SUB-000018' }))[0]); // the table's; the list is for a phone
    expect(document.querySelectorAll('table tbody tr')).toHaveLength(1);
    expect((m.print.mock.calls as unknown as string[][])[0][0]).toContain('SUB-000018');
    expect(document.body.textContent).toContain('نقدي');
  });

  it('the shop\'s data: the owner exports it; nobody else sees the section', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'تصدير بيانات المحل' }));
    await waitFor(() => expect(m.exportData).toHaveBeenCalledWith('t1', 'محل'));
    cleanup();
    m.user = { id: 'someone' };
    open();
    await screen.findAllByText('الخطة الأساسية');
    expect(screen.queryByRole('button', { name: 'تصدير بيانات المحل' })).toBeNull();
  });

  it('Moyasar on: the plan\'s code goes to the checkout; off: there is no online choice', async () => {
    open();
    await screen.findAllByText('الخطة الأساسية');
    await toTransfer();
    expect(screen.queryByRole('radio', { name: /أونلاين/ })).toBeNull();
    expect((screen.getByRole('radio', { name: /تحويل بنكي/ }) as HTMLInputElement).checked).toBe(true);
    cleanup();
    m.online.mockResolvedValue(true);
    m.checkout.mockReturnValue(new Promise(() => undefined));
    open();
    // Two presses from the page to Moyasar.
    fireEvent.click(await screen.findByRole('button', { name: 'جدّد الاشتراك' }));
    fireEvent.click(await screen.findByRole('button', { name: 'ادفع الآن' }));
    await waitFor(() => expect(m.checkout).toHaveBeenCalledWith('basic'));
  });
});

describe('the subscription card says every state itself, with one main button', () => {
  it('active: the end, the renewal price, the staff of the plan\'s limit, and the days left', async () => {
    open();
    const c = await card('active');
    expect(c.textContent).toContain('الخطة الأساسية');
    expect(c.textContent).toContain('3 من 5');
    expect(c.textContent).toContain('باقي 165 يوم');
    expect(c.querySelector('[role=img]')).toBeTruthy();
    expect(primary()).toEqual(['جدّد الاشتراك']);
  });

  it('no end date: «—», never a made-up one', async () => {
    m.tables.tenants = [shop({ subscription_end_date: null, created_at: at(-10) })];
    open();
    const c = await card('active');
    expect(c.querySelector('dd')!.textContent).toBe('—');
    expect(c.querySelector('[role=img]')).toBeNull();
  });

  it('30 days or less', async () => {
    m.tables.tenants = [shop({ subscription_end_date: at(13.5) })];
    open();
    expect((await card('ending')).textContent).toContain('ينتهي بعد 14 يوم');
    expect(primary()).toEqual(['جدّد الاشتراك']);
  });

  it('ended, in the three days of grace: when it locks', async () => {
    m.tables.tenants = [shop({ subscription_end_date: at(-1) })];
    open();
    const c = await card('grace');
    expect(c.textContent).toContain('انتهى');
    expect(c.textContent).toContain(new Date(at(2)).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric' }));
    expect(primary()).toEqual(['جدّد الاشتراك']);
  });

  it('locked: until when the data is kept, and the button opens the pay page', async () => {
    m.tables.tenants = [shop({ subscription_status: 'locked', subscription_end_date: at(-10), purge_at: '2027-08-15T00:00:00Z' })];
    m.online.mockResolvedValue(true);
    open();
    const c = await card('locked');
    expect(c.textContent).toContain('محلك مقفل لين تجدد');
    expect(c.textContent).toMatch(/بيانات محلك محفوظة حتى .*2027/);
    await waitFor(() => expect(c.textContent).toContain('أول ما تدفع أونلاين يفتح المحل'));
    expect(primary()).toEqual(['ادفع وافتح المحل']);
    fireEvent.click(screen.getByRole('button', { name: 'ادفع وافتح المحل' }));
    expect(await screen.findByRole('button', { name: 'ادفع الآن' })).toBeTruthy();
  });

  it('a transfer under review: its date and the price after the coupon, no main button, and a link to pay online', async () => {
    m.tables.subscription_requests = [{ id: 'r', tenant_id: 't1', status: 'pending', amount: 899, original_amount: 999, discount_amount: 100, created_at: at(-1) }];
    m.online.mockResolvedValue(true);
    open();
    const c = await card('review');
    expect(c.textContent).toContain('وصلنا إثبات تحويلك');
    expect(c.textContent).toContain('899');
    expect(primary()).toEqual([]);
    fireEvent.click(await screen.findByRole('button', { name: 'ادفع أونلاين' }));
    expect(await screen.findByText(/لا تدفع مرة ثانية وانتظر الاعتماد/)).toBeTruthy();
  });

  it('an online payment that did not go through: try again; not once its link is over', async () => {
    m.tables.billing_payments = [{ status: 'failed', expires_at: at(0.5) }];
    open();
    expect((await card('failed')).textContent).toContain('ما اكتمل الدفع');
    expect(primary()).toEqual(['حاول مرة ثانية']);
    cleanup();
    m.tables.billing_payments = [{ status: 'failed', expires_at: at(-1) }];
    open();
    await card('active');
  });

  it('the trial: what is left, then the plan with its own features; no empty table of payments', async () => {
    m.tables.tenants = [shop({ plan_id: 'free', subscription_status: 'trial', is_trial: true, subscription_end_date: null, created_at: at(-8), trial_ends_at: at(5.5) })];
    m.tables.saas_subscription_payments = [];
    open();
    expect((await card('trial')).textContent).toContain('باقي 6 أيام');
    expect(document.body.textContent).toContain('إدارة العملاء');
    expect(screen.queryByText('المدفوعات والفواتير')).toBeNull();
    expect(primary()).toEqual(['اشترك الآن']);
  });

  it('the page that could not be read says so, with a way to read it again', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    m.tables.tenants = [];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'جرّب مرة ثانية' }));
    m.tables.tenants = [shop()];
    fireEvent.click(await screen.findByRole('button', { name: 'جرّب مرة ثانية' }));
    await card('active');
    quiet.mockRestore();
  });
});

describe('the pay page', () => {
  const MONTHLY = { ...BASIC, id: 'monthly', name: 'الشهرية', price: 99, billing_period: 'month' };

  it('has its own address, and the way back leaves it', async () => {
    open('/settings?tab=billing&pay=1');
    fireEvent.click(await screen.findByRole('button', { name: 'الاشتراك والدفع' }));
    await card('active');
    expect(screen.getByTestId('where').textContent).toBe('?tab=billing');
  });

  it('online first, its details only; the coupon belongs to the transfer', async () => {
    m.online.mockResolvedValue(true);
    open('/settings?tab=billing&pay=1');
    expect((await screen.findByRole('radio', { name: /أونلاين/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByLabelText(/رقم الحوالة/)).toBeNull();
    expect(document.body.textContent).toContain('عندك كود خصم؟ يشتغل حالياً مع التحويل البنكي.');
    expect(primary()).toEqual(['ادفع الآن']);
    const line = () => screen.getByTestId('subscription-commitment');
    expect(line().compareDocumentPosition(screen.getByRole('button', { name: 'ادفع الآن' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /تحويل بنكي/ }));
    expect(refField()).toBeTruthy();
    expect(primary()).toEqual([SEND]);
    expect(line()).toBeTruthy();
    // The plan is one: nothing to choose. Card, till and cash are not ways to pay Seen.
    expect(screen.getAllByRole('radio')).toHaveLength(2);
  });

  it('two paid plans: a choice over the way of paying; the monthly one is by transfer only', async () => {
    m.tables.plans = [FREE, MONTHLY, BASIC];
    m.online.mockResolvedValue(true);
    open('/settings?tab=billing&pay=1');
    expect((await screen.findByRole('radio', { name: /الخطة الأساسية/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /الشهرية/ }));
    expect(screen.queryByRole('radio', { name: /أونلاين/ })).toBeNull();
    expect(screen.getByTestId('pay-amount').textContent).toContain('99');
    expect(screen.getByTestId('subscription-commitment').textContent).toContain('عن شهر.');
  });

  it('another plan drops the checked coupon', async () => {
    m.tables.plans = [FREE, MONTHLY, BASIC];
    open('/settings?tab=billing&pay=1');
    fireEvent.change(await screen.findByLabelText(/كود الخصم/), { target: { value: 'OFF-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'تحقق' }));
    await waitFor(() => expect(screen.getByTestId('pay-amount').textContent).toContain('899'));
    fireEvent.click(screen.getByRole('radio', { name: /الشهرية/ }));
    await waitFor(() => expect(screen.getByTestId('pay-amount').textContent).not.toContain('899'));
  });

  it('a refusal is a sentence, never a code', async () => {
    m.online.mockResolvedValue(true);
    m.checkout.mockRejectedValue(new Error('x_internal'));
    open('/settings?tab=billing&pay=1');
    fireEvent.click(await screen.findByRole('button', { name: 'ادفع الآن' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/ما قدرنا نفتح صفحة الدفع/);
  });

  it('the setup note stays before paying for a shop that has not finished it', async () => {
    m.setupPending = true;
    open('/settings?tab=billing&pay=1');
    expect(await screen.findByTestId('setup-before-pay')).toBeTruthy();
  });

  it('a sent transfer returns to the subscription page', async () => {
    open('/settings?tab=billing&pay=1');
    fireEvent.change(await screen.findByLabelText(/رقم الحوالة/), { target: { value: 'FT-1' } });
    fireEvent.click(screen.getByRole('button', { name: SEND }));
    await waitFor(() => expect(m.toast.success).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('?tab=billing'));
  });
});
