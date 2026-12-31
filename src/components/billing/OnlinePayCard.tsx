import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CreditCard } from 'lucide-react';
import { PriceDisplay } from '../PriceDisplay';
import { Button } from '../ui/Button';
import { CommitmentLine, PlanTerm } from './SubscriptionCommitment';
import { BillingRefused, onlinePaymentOn, startCheckout } from '../../services/billingService';
import { planNameText } from '../../utils/planText';
import { localeOf } from '../../lib/direction';

type Plan = { id: string; name: string; price: number; billing_period?: string | null };
type Tenant = { plan_id?: string | null; subscription_end_date?: string | null; license_type?: string | null } | null;

/** The plans paid online: yearly and priced -- the server refuses the rest. The shop's own first. */
export function onlinePlans<P extends Plan>(plans: P[], ownId: string | null | undefined): P[] {
  const yearly = plans.filter((p) => Number(p.price) > 0 && p.billing_period === 'year');
  return [...yearly].sort((a, b) => Number(b.id === ownId) - Number(a.id === ownId) || Number(a.price) - Number(b.price));
}

/** The end after paying: a year from the later of today and the current end, as apply_billing_payment. */
export function endAfterPaying(current: string | null | undefined, now: Date = new Date()): Date {
  const end = current ? new Date(current) : now;
  const from = new Date(Math.max(end.getTime() || 0, now.getTime()));
  from.setFullYear(from.getFullYear() + 1);
  return from;
}

const KNOWN = new Set(['online_payment_off', 'provider_unavailable', 'plan_not_annual', 'shop_closed', 'lifetime_shop', 'link_being_made']);

/**
 * «ادفع أونلاين» (seen-moyasar-payments-task.md, phase 3): what is paid, until when, and Moyasar's page.
 * Not shown when the server has no Moyasar keys; the bank transfer below is as it was.
 */
export default function OnlinePayCard({ plans, tenant, transferPending, go = (url) => window.location.assign(url) }: {
  plans: Plan[]; tenant: Tenant; transferPending: boolean; go?: (url: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [on, setOn] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offered = onlinePlans(plans, tenant?.plan_id);
  const plan = offered.find((p) => p.id === picked) ?? offered[0];
  const possible = !!plan && tenant?.license_type !== 'lifetime';

  useEffect(() => {
    if (!possible) return;
    let alive = true;
    void onlinePaymentOn().then((v) => { if (alive) setOn(v); });
    return () => { alive = false; };
  }, [possible]);

  if (!on || !possible) return null;

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      go((await startCheckout(plan.id)).url);
      // Still busy: the browser is on its way to Moyasar.
    } catch (err) {
      const reason = err instanceof BillingRefused && KNOWN.has(err.reason) ? err.reason : 'provider_unavailable';
      setError(t(`billing.online.error.${reason}`));
      setBusy(false);
    }
  };

  return (
    <section id="pay-online" data-online-pay aria-labelledby="pay-online-title" className="rounded-2xl border border-brand/30 bg-surface p-5 sm:p-8 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="pay-online-title" className="flex items-center gap-2 text-xl font-black text-content">
          <CreditCard size={20} className="text-brand" aria-hidden="true" />
          {t('billing.online.title')}
        </h3>
        <p className="text-2xl font-black text-content"><PriceDisplay amount={Number(plan.price)} /><PlanTerm period="year" /></p>
      </div>

      {offered.length > 1 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-bold text-content-muted">{t('billing.online.choose_plan')}</legend>
          {offered.map((p) => (
            <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm font-bold text-content">
              <input type="radio" name="online-plan" checked={p.id === plan.id} onChange={() => setPicked(p.id)} />
              {planNameText(p.name, t)} · <PriceDisplay amount={Number(p.price)} />
            </label>
          ))}
        </fieldset>
      ) : <p className="text-sm font-bold text-content-muted">{planNameText(plan.name, t)}</p>}

      <p className="text-sm font-bold text-content">
        {t('billing.online.until', { date: endAfterPaying(tenant?.subscription_end_date).toLocaleDateString(localeOf(i18n.language), { dateStyle: 'long' }) })}
      </p>
      <p className="text-sm font-bold text-content-muted">{t('billing.online.where')}</p>
      <p className="text-sm font-bold text-content-muted">{t('billing.online.no_coupon')}</p>
      {transferPending && <p role="status" className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm font-bold text-content">{t('billing.online.transfer_pending')}</p>}
      <CommitmentLine amount={Number(plan.price)} period="year" />
      {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
      <Button onClick={() => void pay()} loading={busy} className="w-full sm:w-auto">{t('billing.online.pay')}</Button>
    </section>
  );
}
