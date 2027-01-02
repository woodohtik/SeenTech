import React from 'react';
import { useTranslation } from 'react-i18next';
import { SHOP_DELETE_WITHIN_DAYS } from '../../legal/shopRetention';
import { ACTIVATION_BUSINESS_DAYS } from '../../legal/refundTerms';
import type { SubscriptionPayment } from '../../lib/subscriptionReceipt';
import type { SubscriptionRequest } from '../../services/subscriptionRequestService';
import { PriceDisplay } from '../PriceDisplay';
import { Button } from '../ui/Button';
import { StatusPill, type PillTone } from './StatusPill';
import { PlanTerm } from './SubscriptionCommitment';
import { termProgress, type BillingPlan, type BillingTenant, type SubscriptionState } from './subscriptionState';

export const CARD = 'rounded-xl border border-border bg-surface p-5 sm:p-7';

/** A thin bar with what passed of a term, read out as a sentence. */
export function TermBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="h-2 overflow-hidden rounded-full bg-border">
      <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 sm:block">
      <dt className="text-base text-content-muted">{label}</dt>
      <dd className="m-0 text-lg font-bold text-content sm:font-heading sm:text-2xl">{children}</dd>
    </div>
  );
}

/**
 * The shop's subscription and its one button (seen-subscription-page-redesign-task.md): every state is said here,
 * in the card itself -- no second banner over it. The trial has its own section (TrialSection.tsx).
 */
export default function SubscriptionCard({ state, tenant, planName, plan, staffCount, payments, pending, online, day, onPay }: {
  state: Exclude<SubscriptionState, { kind: 'trial' }>;
  tenant: BillingTenant; planName: string; plan: BillingPlan | null; staffCount: number | null; payments: SubscriptionPayment[];
  pending: SubscriptionRequest | null;
  /** Whether this shop can pay online now. */
  online: boolean;
  day: (v: string | Date) => string;
  onPay: () => void;
}) {
  const { t } = useTranslation();
  const purge = tenant.purge_at ? t('subscription.lock_purge_warning', { date: day(tenant.purge_at), days: SHOP_DELETE_WITHIN_DAYS }) : null;

  const say = (): { title: string; tone: PillTone; pill: string; text: React.ReactNode; button: string | null } => {
    switch (state.kind) {
      case 'review': return {
        title: t('billing.card.review_title'), tone: 'wait', pill: t('billing.card.review_pill'), button: null,
        text: <>
          {pending && <>{t('billing.card.review_sent', { date: day(pending.created_at) })} <PriceDisplay amount={pending.amount} />. </>}
          {t('billing.card.review_text', { days: ACTIVATION_BUSINESS_DAYS })}
        </>,
      };
      case 'locked': return {
        title: t('billing.card.locked_title'), tone: 'bad', pill: t('billing.card.locked_pill'), button: t('billing.card.locked_button'),
        text: <>{purge} {online && t('billing.card.locked_online')}</>,
      };
      case 'failed': return { title: planName, tone: 'bad', pill: t('billing.card.failed_pill'), text: t('billing.card.failed_text'), button: t('billing.card.failed_button') };
      case 'grace': return {
        title: planName, tone: 'bad', pill: t('billing.card.ended_pill'), button: t('billing.card.renew'),
        text: state.lockAt ? t('billing.card.grace_text', { date: day(state.lockAt) }) : t('billing.card.grace_over_text'),
      };
      case 'ending': return {
        title: planName, tone: 'wait', pill: t('billing.card.ending_pill', { count: state.days }), button: t('billing.card.renew'),
        text: t('billing.card.ending_text', { date: day(tenant.subscription_end_date!) }),
      };
      case 'suspended': return { title: planName, tone: 'bad', pill: t('billing.status.suspended'), text: t('billing.card.no_auto_renew'), button: t('billing.card.renew') };
      default: return { title: planName, tone: 'good', pill: t('billing.status.active'), text: t('billing.card.no_auto_renew'), button: t('billing.card.renew') };
    }
  };
  const s = say();
  const full = state.kind === 'active' || state.kind === 'suspended';
  const term = full ? termProgress(tenant.subscription_end_date, plan?.billing_period, payments) : null;
  const max = Number(plan?.max_staff) || 0;

  return (
    <section aria-labelledby="subscription-plan" data-subscription={state.kind} className={`${CARD} flex flex-col gap-6`}>
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h3 id="subscription-plan" className="m-0 text-2xl font-extrabold text-content sm:text-[28px]">{s.title}</h3>
            <StatusPill tone={s.tone}>{s.pill}</StatusPill>
          </div>
          <p className="m-0 text-base text-content-muted sm:text-lg">{s.text}</p>
        </div>
        {s.button && <Button onClick={onPay} className="w-full px-8 text-lg shadow-none sm:w-auto">{s.button}</Button>}
        {/* A transfer is on its way: paying online is there, but it is not what the page asks for. */}
        {!s.button && online && <Button variant="ghost" onClick={onPay} className="w-full text-brand sm:w-auto">{t('billing.card.review_online')}</Button>}
      </div>

      {full && (
        <dl className="m-0 grid gap-2 border-t border-border pt-5 sm:grid-cols-3 sm:gap-5">
          <Fact label={t('billing.card.ends')}>{tenant.subscription_end_date ? day(tenant.subscription_end_date) : '—'}</Fact>
          <Fact label={t('billing.card.price')}>{plan && Number(plan.price) > 0 ? <><PriceDisplay amount={Number(plan.price)} /><PlanTerm period={plan.billing_period} /></> : '—'}</Fact>
          <Fact label={t('billing.card.staff')}>{staffCount === null ? '—' : max > 0 ? t('billing.card.staff_of', { used: staffCount, max }) : staffCount}</Fact>
        </dl>
      )}

      {term && (
        <div className="flex flex-col gap-2">
          <TermBar percent={term.percent} label={t('billing.card.term_label', { passed: term.passed, left: term.days })} />
          <div className="flex justify-between gap-3 text-base text-content-muted">
            <span>{t('billing.card.started', { date: day(term.start) })}</span>
            <span className="font-medium text-content">{t('billing.card.days_left', { count: term.days })}</span>
          </div>
        </div>
      )}
    </section>
  );
}
