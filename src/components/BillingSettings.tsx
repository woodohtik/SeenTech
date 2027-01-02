import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase/client';
import { localeOf } from '../lib/direction';
import type { SubscriptionPayment } from '../lib/subscriptionReceipt';
import { fetchMySubscriptionRequests, type SubscriptionRequest } from '../services/subscriptionRequestService';
import { getBankTransferSettings, type BankTransferSettings } from '../services/bankTransferService';
import { lastOnlineAttempt, onlinePaymentOn } from '../services/billingService';
import { isTrialPlanId } from '../utils/planTrial';
import { planNameText } from '../utils/planText';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { Button } from './ui/Button';
import BillingFooter from './billing/BillingFooter';
import LockedOwner, { LockedUnread, type LockFrame } from './billing/LockedOwner';
import PayPage from './billing/PayPage';
import PaymentsHistory from './billing/PaymentsHistory';
import SubscriptionCard from './billing/SubscriptionCard';
import { INVOICE_COLUMNS, methodLabel, openInvoice } from './billing/subscriptionInvoice';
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
      .select(INVOICE_COLUMNS)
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
 * ?pay=1, so the browser's back button returns here -- the page that pays. The lock screen shows it too: with
 * `lock`, a locked shop's card is the panel of the state screen (seen-state-screens-task.md).
 */
export default function BillingSettings({ tenantId, lock }: { tenantId: string; lock?: LockFrame }) {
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
  const state = data?.tenant ? subscriptionState(data.tenant, { transferPending: data.requests.some((r) => r.status === 'pending'), lastOnline: data.lastOnline }) : null;
  const paying = params.get('pay') === '1';
  const invoices = params.get('invoices') === '1';
  // The shop stays behind its lock until its data says otherwise; paying, and the invoices, are ordinary pages.
  const onScene = !!lock && !paying && !invoices && (!state || state.kind === 'locked' || state.kind === 'review');
  const scene = state?.kind === 'review' ? 'held' : 'locked';
  const onView = lock?.onView;
  useEffect(() => { onView?.({ scene, plain: !onScene }); }, [onView, scene, onScene]);

  if (tenantId === 'saas_management') return null;
  if (onScene && !data?.tenant) return <LockedUnread failed={failed} onAgain={() => { setFailed(false); void load(); }} />;
  if (failed && !data?.tenant) {
    return (
      <div role="alert" className="flex flex-col items-start gap-4 rounded-xl border border-border bg-surface p-7">
        <p className="m-0 text-lg text-content">{t('billing.load_failed')}</p>
        <Button variant="secondary" onClick={() => { setFailed(false); void load(); }}>{t('billing.load_again')}</Button>
      </div>
    );
  }
  if (!data?.tenant || !state) return <div role="status" aria-label={t('billing.loading_text')} className="h-72 animate-pulse rounded-xl border border-border bg-surface-muted motion-reduce:animate-none" />;

  const { tenant, plans, payments } = data;
  const pending = data.requests.find((r) => r.status === 'pending') ?? null;
  const toPay = payablePlans(plans, tenant.plan_id);
  const plan = plans.find((p) => p.id === tenant.plan_id) ?? null;
  const planName = isTrialPlanId(tenant?.plan_id) ? t('billing.trial.title') : planNameText(plan?.name ?? payments[0]?.plan_name, t) || t('billing.history.item_fallback');

  const show = (view: 'pay' | 'invoices', on: boolean) => setParams((p) => { const next = new URLSearchParams(p); if (on) next.set(view, '1'); else next.delete(view); return next; }, { replace: !on });
  const setPay = (on: boolean) => show('pay', on);
  const openReceipt = (p: SubscriptionPayment) => { if (!openInvoice(p, tenant.name || '', i18n.language, t)) toastError(t('billing.receipt.popup_blocked')); };
  const canPayOnline = online === true && toPay.some((p) => soldOnline(p, tenant));
  const hasHistory = payments.length > 0 || !isTrialPlanId(tenant.plan_id);
  const history = <PaymentsHistory payments={payments} methodLabel={(m) => methodLabel(m, t)} day={day} onReceipt={openReceipt} />;

  const frame = 'mx-auto w-full max-w-[1040px] text-start';
  if (paying) {
    if (online === null) return <div role="status" aria-label={t('billing.loading_text')} className={`${frame} h-72 animate-pulse rounded-xl border border-border bg-surface-muted motion-reduce:animate-none`} />;
    return (
      <div className={frame}>
        <PayPage tenantId={tenantId} tenant={tenant} plans={plans} bank={data.bank} online={online} transferPending={!!pending} locked={isLocked(tenant)}
          day={day} onBack={() => setPay(false)} onSent={() => { setPay(false); void load(); }} />
      </div>
    );
  }
  if (lock && invoices) {
    return <div className={`${frame} flex flex-col gap-4`}><Button variant="ghost" className="self-start px-0 text-brand" onClick={() => show('invoices', false)}>{t('billing.lock.back')}</Button>{history}</div>;
  }
  if (lock && onScene) {
    return <LockedOwner key={state.kind} tenantId={tenantId} tenant={tenant} plan={toPay[0]} online={canPayOnline} pending={pending} hasPayments={hasHistory} day={day}
      onPay={() => setPay(true)} onPayments={() => show('invoices', true)} onPeek={lock.onPeek} />;
  }
  return (
    <div className={`${frame} flex flex-col gap-8`}>
      <h2 className="m-0 text-[28px] font-extrabold text-content sm:text-4xl">{t('billing.page_title')}</h2>
      {state.kind === 'trial'
        ? <TrialSection state={state} plan={toPay[0]} day={day} onPay={() => setPay(true)} />
        : <SubscriptionCard state={state} tenant={tenant} planName={planName} plan={plan} staffCount={data.staffCount} payments={payments} pending={pending}
            online={canPayOnline} day={day} onPay={() => setPay(true)} />}
      {hasHistory && history}
      <BillingFooter tenantId={tenantId} tenant={tenant} isOwner={!!tenant.owner_uid && user?.id === tenant.owner_uid} />
    </div>
  );
}
