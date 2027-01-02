import React from 'react';
import { useTranslation } from 'react-i18next';
import type { SubscriptionPayment } from '../../lib/subscriptionReceipt';
import { normalizeLang } from '../../lib/direction';
import { planNameText } from '../../utils/planText';
import { PriceDisplay } from '../PriceDisplay';
import { planTermText } from './SubscriptionCommitment';

/** A receipt's term, from its own dates: a month, or a year. */
const periodOf = (p: SubscriptionPayment): string | null =>
  p.period_start && p.period_end ? (new Date(p.period_end).getTime() - new Date(p.period_start).getTime() < 45 * 86_400_000 ? 'month' : 'year') : null;

const LINK = 'min-h-11 cursor-pointer text-start font-semibold text-brand hover:underline';

/**
 * What the shop paid Seen: a table on a computer, a list on a phone. The receipt's number opens it. Its own width
 * decides (not ResponsiveTable's, which is the content area's): the lock screen shows it too, with no content area.
 */
export default function PaymentsHistory({ payments, methodLabel, day, onReceipt }: {
  payments: SubscriptionPayment[]; methodLabel: (m: string | null) => string; day: (v: string | Date) => string; onReceipt: (p: SubscriptionPayment) => void;
}) {
  const { t, i18n } = useTranslation();
  const item = (p: SubscriptionPayment) => {
    const period = periodOf(p);
    const name = planNameText(p.plan_name, t) || t('billing.history.item_fallback');
    return period ? t('billing.history.item', { plan: name, term: planTermText(period, normalizeLang(i18n.language)) }) : name;
  };
  const th = 'border-b border-border bg-surface-muted px-4 text-start font-medium text-content-muted first:ps-6 last:pe-6';
  const td = 'border-b border-border px-4 text-content first:ps-6 last:pe-6';
  return (
    <section aria-labelledby="billing-history" className="flex flex-col gap-4">
      <h3 id="billing-history" className="m-0 text-xl font-extrabold text-content sm:text-2xl">{t('billing.history.title')}</h3>
      {payments.length === 0 ? <p className="m-0 text-base text-content-muted">{t('billing.history.empty')}</p> : (
        // Its own width decides (not ResponsiveTable's, the content area's): the lock screen has no content area.
        <div className="@container overflow-clip rounded-xl border border-border bg-surface tabular-nums">
          <div className="hidden @2xl:block">
            <table className="w-full border-separate border-spacing-0 [&_tbody_tr:last-child_td]:border-b-0">
              <thead><tr>
                <th scope="col" className={th}>{t('billing.receipt.date_paid')}</th>
                <th scope="col" className={th}>{t('billing.history.item_col')}</th>
                <th scope="col" className={th}>{t('billing.receipt.method')}</th>
                <th scope="col" className={th}>{t('billing.pay.amount')}</th>
                <th scope="col" className={th}>{t('billing.receipt_button')}</th>
              </tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className={td}>{day(p.created_at)}</td>
                    <td className={td}>{item(p)}</td>
                    <td className={td}>{methodLabel(p.payment_method)}</td>
                    <td className={td}><PriceDisplay amount={Number(p.amount)} /></td>
                    <td className={td}><button type="button" className={LINK} aria-label={`${t('billing.receipt_button')} ${p.receipt_number}`} onClick={() => onReceipt(p)}><bdi dir="ltr">{p.receipt_number}</bdi></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="m-0 list-none divide-y divide-border p-0 @2xl:hidden">{payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="m-0 font-medium text-content">{day(p.created_at)}</p>
                <p className="m-0 text-base text-content-muted">{methodLabel(p.payment_method)}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <PriceDisplay amount={Number(p.amount)} />
                <button type="button" className={LINK} aria-label={`${t('billing.receipt_button')} ${p.receipt_number}`} onClick={() => onReceipt(p)}><bdi dir="ltr">{p.receipt_number}</bdi></button>
              </div>
            </li>
          ))}</ul>
        </div>
      )}
    </section>
  );
}
