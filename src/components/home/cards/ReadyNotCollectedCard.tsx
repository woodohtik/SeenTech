import React from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, PackageOpen } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { PriceDisplay } from '../../PriceDisplay';
import { openWhatsApp } from '../../../utils/whatsapp';
import { readyMessage } from '../../orders/OrderReadyPrompt';
import type { HomeOrder } from '../../../utils/homeReadings';

/**
 * «جاهز وما انستلم» (question 4: from 3 days), with what is still owed and a
 * button to remind the customer -- WhatsApp opens with the shop's «ready»
 * message, the employee sends it (nothing is sent on its own).
 */
export function ReadyNotCollectedCard({ list, withCount }: { list: { orders: HomeOrder[]; remaining: number; days: number }; withCount?: boolean }) {
  const { t } = useTranslation();
  // The owner reads how many too (seen-role-readings-gaps-task.md, Q1 card 5).
  const title = t('home.ready_not_collected', { days: list.days }) + (withCount && list.orders.length ? ` · ${t('home.owner.ready_count', { count: list.orders.length })}` : '');
  return <ReadyOrdersList list={list} testId="home-ready-not-collected" title={title} empty={t('home.nothing_waiting')} />;
}

/** A list of ready orders with what each still owes and «ذكّر العميل» -- the home page's and the orders desk's. */
export function ReadyOrdersList({ list, testId, title, empty, icon }: {
  list: { orders: HomeOrder[]; remaining: number }; testId: string; title: string; empty: string; icon?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId={testId} title={title} icon={icon ?? <PackageOpen aria-hidden="true" />} tone="warning"
      hint={list.remaining > 0 ? <>{t('home.still_owed')}: <PriceDisplay amount={list.remaining} /></> : undefined}>
      {list.orders.length === 0 ? <ReadingEmpty>{empty}</ReadingEmpty> : (
        <ReadingRows rows={list.orders.slice(0, 10).map((o) => ({
          key: o.id,
          label: <><span className="tabular-nums">#{o.orderNumber}</span> {o.customerName}</>,
          meta: (Number(o.remainingAmount) || 0) > 0 ? <PriceDisplay amount={Number(o.remainingAmount)} /> : undefined,
          value: o.customerPhone ? (
            <button type="button"
              onClick={() => openWhatsApp({ phone: o.customerPhone, kind: 'customer', message: readyMessage({ customerName: o.customerName, orderNumber: o.orderNumber, totalAmount: o.totalAmount, trackingToken: o.trackingToken, phone: o.customerPhone! }) })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-bold text-success hover:border-success/50">
              <MessageCircle size={16} aria-hidden="true" />{t('home.remind')}
            </button>
          ) : <span className="text-sm font-medium text-content-muted">{t('home.no_phone')}</span>,
        }))} />
      )}
    </ReadingCard>
  );
}
