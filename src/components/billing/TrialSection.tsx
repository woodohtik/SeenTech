import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { REFUND_GUARANTEE_DAYS } from '../../legal/refundTerms';
import { planFeatureText, planNameText } from '../../utils/planText';
import { PriceDisplay } from '../PriceDisplay';
import { Button } from '../ui/Button';
import { StatusPill } from './StatusPill';
import { PlanTerm } from './SubscriptionCommitment';
import { CARD, TermBar } from './SubscriptionCard';
import type { BillingPlan, SubscriptionState } from './subscriptionState';

/**
 * A shop on its trial: what is left of it, then the plan with its price and its features (from the `plans` table).
 * White with a blue line, not the mockup's dark: DESIGN.md keeps the dark ink for marketing pages.
 */
export default function TrialSection({ state, plan, day, onPay }: {
  state: Extract<SubscriptionState, { kind: 'trial' }>; plan: BillingPlan | undefined; day: (v: string | Date) => string; onPay: () => void;
}) {
  const { t } = useTranslation();
  const total = Math.max(1, Math.round((state.endsAt.getTime() - state.startedAt.getTime()) / 86_400_000));
  const passed = Math.max(0, total - state.days);
  return (
    <>
      <section aria-labelledby="trial-title" data-subscription="trial" className={`${CARD} flex flex-col gap-4`}>
        <div className="flex flex-wrap items-center gap-3">
          <h3 id="trial-title" className="m-0 text-2xl font-extrabold text-content">{t('billing.trial.title')}</h3>
          <StatusPill tone="wait">{t('billing.card.days_left', { count: state.days })}</StatusPill>
        </div>
        <TermBar percent={(passed / total) * 100} label={t('billing.trial.bar_label', { passed, total })} />
        <p className="m-0 text-base text-content-muted sm:text-lg">{t('billing.trial.text', { date: day(state.endsAt) })}</p>
      </section>

      {plan && (
        <section aria-labelledby="trial-plan" className="flex flex-wrap gap-8 rounded-xl border-2 border-brand bg-surface p-5 sm:p-9">
          <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-4">
            <h3 id="trial-plan" className="m-0 text-2xl font-extrabold text-content sm:text-[28px]">{planNameText(plan.name, t)}</h3>
            <p className="m-0 flex flex-wrap items-baseline gap-x-2 font-heading text-5xl font-bold text-content"><PriceDisplay amount={Number(plan.price)} /><PlanTerm period={plan.billing_period} /></p>
            <Button onClick={onPay} className="w-full px-8 text-lg shadow-none sm:w-auto sm:self-start">{t('billing.trial.subscribe')}</Button>
            <p className="m-0 text-base text-content-muted">{t('billing.trial.guarantee', { days: REFUND_GUARANTEE_DAYS })}</p>
          </div>
          {!!plan.features?.length && (
            <ul className="m-0 flex min-w-0 flex-[1_1_16rem] list-none flex-col justify-center gap-3 p-0">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-3 text-lg text-content">
                  <Check size={20} className="mt-1 shrink-0 text-brand" aria-hidden="true" />
                  {planFeatureText(f, t)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
