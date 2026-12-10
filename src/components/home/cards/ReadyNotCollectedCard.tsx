import React from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, PackageOpen } from 'lucide-react';
import { HomeEmpty, HomeSection } from './HomeSection';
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
    <HomeSection testId={testId} title={title}
      icon={icon ?? <PackageOpen size={18} className="text-warning" aria-hidden="true" />}
      action={list.remaining > 0 ? <span className="text-sm font-black text-content">{t('home.still_owed')}: <PriceDisplay amount={list.remaining} /></span> : undefined}>
      {list.orders.length === 0 ? <HomeEmpty>{empty}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {list.orders.slice(0, 10).map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border border-border">
              <span className="font-black text-content tabular-nums">#{o.orderNumber}</span>
              <span className="font-bold text-content">{o.customerName}</span>
              {(Number(o.remainingAmount) || 0) > 0 && <span className="text-sm font-bold text-content-muted"><PriceDisplay amount={Number(o.remainingAmount)} /></span>}
              <span className="ms-auto">
                {o.customerPhone ? (
                  <button type="button"
                    onClick={() => openWhatsApp({ phone: o.customerPhone, kind: 'customer', message: readyMessage({ customerName: o.customerName, orderNumber: o.orderNumber, totalAmount: o.totalAmount, trackingToken: o.trackingToken, phone: o.customerPhone! }) })}
                    className="min-h-11 px-3 inline-flex items-center gap-1.5 rounded-xl bg-success/10 text-success font-bold text-sm hover:bg-success/20">
                    <MessageCircle size={16} aria-hidden="true" />{t('home.remind')}
                  </button>
                ) : <span className="text-sm text-content-muted">{t('home.no_phone')}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
