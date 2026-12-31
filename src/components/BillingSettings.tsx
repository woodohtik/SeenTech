import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase/client';
import { isRtlLang, localeOf } from '../lib/direction';
import { printSubscriptionReceipt, subscriptionReceiptHtml, type SubscriptionPayment } from '../lib/subscriptionReceipt';
import { REFUND_GUARANTEE_DAYS, RENEWAL_REFUND_DAYS } from '../legal/refundTerms';
import { fetchMySubscriptionRequests, type SubscriptionRequest } from '../services/subscriptionRequestService';
import { getBankTransferSettings, type BankTransferSettings } from '../services/bankTransferService';
import { lastOnlineAttempt, onlinePaymentOn } from '../services/billingService';
import { isTrialPlanId } from '../utils/planTrial';
import { planNameText } from '../utils/planText';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { Button } from './ui/Button';
import BillingFooter from './billing/BillingFooter';
import PayPage from './billing/PayPage';
import PaymentsHistory from './billing/PaymentsHistory';
import SubscriptionCard from './billing/SubscriptionCard';
import TrialSection from './billing/TrialSection';
import { isLocked, payablePlans, soldOnline, subscriptionState, type BillingPlan, type BillingTenant, type OnlineAttempt } from './billing/subscriptionState';

type PageData = {
  tenant: BillingTenant | null; plans: BillingPlan[]; bank: BankTransferSettings | null; payments: SubscriptionPayment[];
  requests: SubscriptionRequest[]; staffCount: number | null; lastOnline: OnlineAttempt;
};

async function readPage(tenantId: string): Promise<PageData> {
  const [tenant, plans, bank, payments, requests, staff, lastOnline] = await Promise.all([
    supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle(),
    // Prices, names and features come from the platform's own table; a plan it switched off is not offered.
    supabase.from('plans').select('*').eq('is_active', true).order('price'),
    getBankTransferSettings(),
    // Seen's own ledger (PLATFORM-05), not public.payments, which is the shop's sales.
    supabase.from('saas_subscription_payments')
      .select('id, receipt_number, plan_name, amount, original_amount, discount_amount, payment_method, reference, period_start, period_end, created_at')
      .eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(100),
    fetchMySubscriptionRequests(tenantId),
    // As enforce_staff_plan_limit counts them.
    supabase.from('staff').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'active'),
    lastOnlineAttempt(tenantId),
  ]);
  if (tenant.error) throw tenant.error;
  return {
    tenant: tenant.data as BillingTenant | null, plans: (plans.data ?? []) as BillingPlan[], bank, payments: (payments.data ?? []) as SubscriptionPayment[],
    requests, staffCount: staff.error ? null : staff.count, lastOnline,
  };
}

/**
 * «الاشتراك والدفع» (seen-subscription-page-redesign-task.md): the shop's subscription, its payments, and -- at
 * ?pay=1, so the browser's back button returns here -- the page that pays. The lock screen shows it too.
 */
export default function BillingSettings({ tenantId }: { tenantId: string }) {
  const { t, i18n } = useTranslation();
  const { error: toastError } = useToast();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<PageData | null>(null);
  const [failed, setFailed] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);
  const latest = useRef('');

  const load = useCallback(async () => {
    latest.current = tenantId;
    try {
      const next = await readPage(tenantId);
      if (latest.current === tenantId) { setData(next); setFailed(!next.tenant); }
    } catch (err) {
      console.error('فشل جلب بيانات الاشتراك:', err);
      if (latest.current === tenantId) setFailed(true);
    }
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId || tenantId === 'saas_management') return;
    let alive = true;
    void load();
    void onlinePaymentOn().then((v) => { if (alive) setOnline(v); });
    const again = () => { void load(); };
    window.addEventListener('subscription_request_updated', again);
    return () => { alive = false; window.removeEventListener('subscription_request_updated', again); };
  }, [tenantId, load]);

  const day = (v: string | Date) => new Date(v).toLocaleDateString(localeOf(i18n.language), { year: 'numeric', month: 'long', day: 'numeric' });
  // A way of paying no longer offered (a card, a till, cash) keeps its name on the old payments.
  const methodLabel = (m: string | null) =>
    m === 'online' ? t('billing.payment_method_online') : m === 'card' ? t('billing.payment_method_card') : m === 'bank_transfer' ? t('billing.payment_method_bank') : m === 'cash' ? t('billing.payment_method_cash') : t('billing.payment_method_pos');

  if (tenantId === 'saas_management') return null;
  if (failed && !data?.tenant) {
    return (
      <div role="alert" className="flex flex-col items-start gap-4 rounded-xl border border-border bg-surface p-7">
        <p className="m-0 text-lg text-content">{t('billing.load_failed')}</p>
        <Button variant="secondary" onClick={() => { setFailed(false); void load(); }}>{t('billing.load_again')}</Button>
      </div>
    );
  }
  if (!data?.tenant) return <div role="status" aria-label={t('billing.loading_text')} className="h-72 animate-pulse rounded-xl border border-border bg-surface-muted motion-reduce:animate-none" />;

  const { tenant, plans, payments } = data;
  const pending = data.requests.find((r) => r.status === 'pending') ?? null;
  const state = subscriptionState(tenant, { transferPending: !!pending, lastOnline: data.lastOnline });
  const toPay = payablePlans(plans, tenant.plan_id);
  const plan = plans.find((p) => p.id === tenant.plan_id) ?? null;
  const planName = isTrialPlanId(tenant?.plan_id) ? t('billing.trial.title') : planNameText(plan?.name ?? payments[0]?.plan_name, t) || t('billing.history.item_fallback');

  const setPay = (on: boolean) => setParams((p) => { const next = new URLSearchParams(p); if (on) next.set('pay', '1'); else next.delete('pay'); return next; }, { replace: !on });

  // P5 (PLATFORM-06, question 7): a receipt, not a tax invoice -- Seen is not VAT-registered.
  const openReceipt = (p: SubscriptionPayment) => {
    const html = subscriptionReceiptHtml(p, {
      shopName: tenant.name || '',
      locale: localeOf(),
      dir: isRtlLang(i18n.language) ? 'rtl' : 'ltr',
      lang: i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar',
      methodLabel: methodLabel(p.payment_method),
      labels: {
        title: t('billing.receipt.title'),
        receiptNo: t('billing.receipt.number'), date: t('billing.receipt.date'), shop: t('billing.receipt.shop'),
        plan: t('billing.receipt.plan'), period: t('billing.receipt.period'), method: t('billing.receipt.method'),
        reference: t('billing.receipt.reference'), discount: t('billing.receipt.discount'), total: t('billing.receipt.total'),
        refund: t('billing.receipt.refund_summary', { days: REFUND_GUARANTEE_DAYS, renewalDays: RENEWAL_REFUND_DAYS }),
      },
    });
    if (!printSubscriptionReceipt(html)) toastError(t('billing.receipt.popup_blocked'));
  };

  const frame = 'mx-auto w-full max-w-[1040px] text-start';
  if (params.get('pay') === '1') {
    if (online === null) return <div role="status" aria-label={t('billing.loading_text')} className={`${frame} h-72 animate-pulse rounded-xl border border-border bg-surface-muted motion-reduce:animate-none`} />;
    return (
      <div className={frame}>
        <PayPage tenantId={tenantId} tenant={tenant} plans={plans} bank={data.bank} online={online} transferPending={!!pending} locked={isLocked(tenant)}
          day={day} onBack={() => setPay(false)} onSent={() => { setPay(false); void load(); }} />
      </div>
    );
  }
  return (
    <div className={`${frame} flex flex-col gap-8`}>
      <h2 className="m-0 text-[28px] font-extrabold text-content sm:text-4xl">{t('billing.page_title')}</h2>
      {state.kind === 'trial'
        ? <TrialSection state={state} plan={toPay[0]} day={day} onPay={() => setPay(true)} />
        : <SubscriptionCard state={state} tenant={tenant} planName={planName} plan={plan} staffCount={data.staffCount} payments={payments} pending={pending}
            online={online === true && toPay.some((p) => soldOnline(p, tenant))} day={day} onPay={() => setPay(true)} />}
      {(payments.length > 0 || !isTrialPlanId(tenant.plan_id)) && <PaymentsHistory payments={payments} methodLabel={methodLabel} day={day} onReceipt={openReceipt} />}
      <BillingFooter tenantId={tenantId} tenant={tenant} isOwner={!!tenant.owner_uid && user?.id === tenant.owner_uid} />
    </div>
  );
}
