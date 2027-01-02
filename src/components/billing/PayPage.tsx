import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import { ACTIVATION_BUSINESS_DAYS } from '../../legal/refundTerms';
import { cn } from '../../lib/utils';
import { planNameText } from '../../utils/planText';
import type { BankTransferSettings } from '../../services/bankTransferService';
import { BillingRefused, startCheckout } from '../../services/billingService';
import { PriceDisplay } from '../PriceDisplay';
import { Button } from '../ui/Button';
import SetupBeforePayNote from '../setup/SetupBeforePayNote';
import { CARD } from './SubscriptionCard';
import { CommitmentLine, PlanTerm, planTermText } from './SubscriptionCommitment';
import { normalizeLang } from '../../lib/direction';
import TransferFields from './TransferFields';
import { useTransferRequest } from './useTransferRequest';
import { endAfterPaying, payablePlans, soldOnline, type BillingPlan, type BillingTenant } from './subscriptionState';

const KNOWN = new Set(['online_payment_off', 'provider_unavailable', 'plan_not_annual', 'shop_closed', 'lifetime_shop', 'link_being_made']);
const CARDS = ['mada', 'visa', 'mastercard'] as const;

function Choice({ name, checked, onChange, title, children }: { name: string; checked: boolean; onChange: () => void; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <label className={cn('flex min-h-[76px] cursor-pointer items-center gap-3.5 rounded-lg border-2 px-4 py-3 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand',
      checked ? 'border-brand bg-brand/5' : 'border-border bg-surface')}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-5 shrink-0 accent-brand outline-none" />
      <span className="flex min-w-0 flex-col">
        <span className="text-lg font-semibold text-content">{title}</span>
        {children && <span className="text-base text-content-muted">{children}</span>}
      </span>
    </label>
  );
}

/**
 * Paying for the subscription (seen-subscription-page-redesign-task.md): one choice -- online at Moyasar, or a bank
 * transfer with its proof -- its details only, and a summary with the one button. It replaced the transfer window
 * and the online card. Online is not offered without Moyasar's keys, nor for a monthly plan (the server refuses it).
 */
export default function PayPage({ tenantId, tenant, plans, bank, online, transferPending, locked, day, onBack, onSent, go = (url) => window.location.assign(url) }: {
  tenantId: string; tenant: BillingTenant; plans: BillingPlan[]; bank: BankTransferSettings | null;
  /** onlinePaymentOn(): Moyasar's keys are on the server. */
  online: boolean;
  transferPending: boolean; locked: boolean; day: (v: string | Date) => string; onBack: () => void; onSent: () => void; go?: (url: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const offered = payablePlans(plans, tenant.plan_id);
  const [picked, setPicked] = useState<string | null>(null);
  const plan = offered.find((p) => p.id === picked) ?? offered[0];
  const [wanted, setWanted] = useState<'online' | 'transfer'>('online');
  const canOnline = online && soldOnline(plan, tenant);
  const method = canOnline ? wanted : 'transfer';
  const transfer = useTransferRequest({ tenantId, tenant, planId: plan?.id ?? '', onSent });
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The page changed without a new address path: start at its top, and say its name to a screen reader.
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); titleRef.current?.scrollIntoView?.({ block: 'center' }); }, []);

  const payOnline = async () => {
    setBusy(true);
    setRefusal(null);
    try {
      go((await startCheckout(plan.id)).url);
      // Still busy: the browser is on its way to Moyasar.
    } catch (err) {
      const reason = err instanceof BillingRefused && KNOWN.has(err.reason) ? err.reason : 'provider_unavailable';
      setRefusal(t(`billing.online.error.${reason}`));
      setBusy(false);
    }
  };

  const title = locked ? t('billing.pay.title_locked') : tenant.subscription_end_date ? t('billing.pay.title_renew') : t('billing.pay.title_new');
  const back = (
    <button type="button" onClick={onBack} className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 self-start text-lg font-semibold text-brand hover:underline">
      <ArrowRight size={20} className="ltr:rotate-180" aria-hidden="true" />{t('billing.page_title')}
    </button>
  );
  if (!plan) return <div className="flex flex-col gap-4">{back}<p role="alert" className="m-0 text-lg text-content">{t('billing.pay.no_plans')}</p></div>;

  const price = Number(plan.price);
  const amount = method === 'transfer' && transfer.coupon ? transfer.coupon.final_amount : price;
  const row = 'flex items-start justify-between gap-3 text-lg text-content';
  return (
    <form
      data-pay={method}
      className="flex flex-col gap-6"
      onSubmit={(e) => { e.preventDefault(); void (method === 'online' ? payOnline() : transfer.submit()); }}
    >
      <div className="flex flex-col gap-1">
        {back}
        <h2 ref={titleRef} tabIndex={-1} className="m-0 text-[28px] font-extrabold text-content shadow-none! outline-none! sm:text-4xl">{title}</h2>
      </div>
      <SetupBeforePayNote />{/* seen-trial-skip-setup-task.md: the setup comes after subscribing */}

      <div className="flex flex-wrap items-start gap-6">
        <div className={cn(CARD, 'flex min-w-0 flex-[999_1_min(100%,30rem)] flex-col gap-5')}>
          {offered.length > 1 && (
            <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
              <legend className="mb-3 font-heading text-xl font-extrabold text-content">{t('billing.online.choose_plan')}</legend>
              {offered.map((p) => (
                <React.Fragment key={p.id}><Choice name="pay-plan" checked={p.id === plan.id} onChange={() => setPicked(p.id)} title={planNameText(p.name, t)}>
                  <PriceDisplay amount={Number(p.price)} /><PlanTerm period={p.billing_period} />
                </Choice></React.Fragment>
              ))}
            </fieldset>
          )}
          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <legend className="mb-3 font-heading text-xl font-extrabold text-content">{t('billing.pay.how')}</legend>
            {canOnline && <Choice name="pay-method" checked={method === 'online'} onChange={() => setWanted('online')} title={t('billing.pay.online')}>{t('billing.pay.online_hint')}</Choice>}
            <Choice name="pay-method" checked={method === 'transfer'} onChange={() => setWanted('transfer')} title={t('billing.payment_method_bank')}>{t('billing.pay.transfer_hint', { days: ACTIVATION_BUSINESS_DAYS })}</Choice>
          </fieldset>

          <div className="flex flex-col gap-4 border-t border-border pt-5">
            {method === 'online' ? (
              <>
                <p className="m-0 text-lg text-content">{t('billing.pay.online_where')}</p>
                <ul aria-label={t('billing.pay.cards_label')} className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {CARDS.map((c) => <li key={c} className="rounded-md border border-border px-3 py-1 text-base font-medium text-content">{t(`billing.pay.card_${c}`)}</li>)}
                </ul>
                <p className="m-0 text-base text-content-muted">{t('billing.pay.online_coupon')}</p>
              </>
            ) : <TransferFields bank={bank} transfer={transfer} />}
          </div>
        </div>

        <aside aria-labelledby="pay-summary" className={cn(CARD, 'sticky top-4 flex min-w-0 flex-[1_1_min(100%,21rem)] flex-col gap-4')}>
          <h3 id="pay-summary" className="m-0 text-xl font-extrabold text-content">{t('billing.pay.summary')}</h3>
          <div className={row}><span>{t('billing.history.item', { plan: planNameText(plan.name, t), term: planTermText(plan.billing_period, normalizeLang(i18n.language)) })}</span>
            {amount !== price && <span className="shrink-0 line-through"><PriceDisplay amount={price} /></span>}</div>
          {amount !== price && <div className={row}><span>{t('billing.receipt.discount')}</span><span className="flex shrink-0 text-success" dir="ltr">-<PriceDisplay amount={price - amount} /></span></div>}
          <div className={row}><span>{t('billing.pay.new_end')}</span><span className="shrink-0 font-medium">{day(endAfterPaying(tenant.subscription_end_date, plan.billing_period))}</span></div>
          <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
            <span className="text-lg font-semibold text-content">{t('billing.pay.amount')}</span>
            <span className="font-heading text-[34px] font-bold text-content" data-testid="pay-amount"><PriceDisplay amount={amount} /></span>
          </div>
          {transferPending && <p role="status" className="m-0 rounded-lg border border-warning/40 bg-[var(--seen-warning-bg)] p-3 text-base font-medium text-content">{t('billing.online.transfer_pending')}</p>}
          {/* The founder's line of 7 December 2026, over the button for both ways of paying. */}
          <CommitmentLine amount={amount} period={plan.billing_period} />
          {method === 'online' && refusal && <p role="alert" className="m-0 text-base font-medium text-danger">{refusal}</p>}
          <Button type="submit" loading={method === 'online' ? busy : transfer.sending} disabled={method === 'transfer' && !bank} className="w-full text-lg shadow-none">
            {method === 'online' ? t('billing.online.pay') : t('billing.pay.send_proof')}
          </Button>
        </aside>
      </div>
    </form>
  );
}
