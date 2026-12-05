import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { DialogFrame } from '../../ui/DialogFrame';
import { PriceDisplay } from '../../PriceDisplay';
import { dateText } from '../../../lib/dateText';
import type { HomeOrder } from '../../../utils/homeReadings';

/** Every number opens its list (the study's principle 3): the orders behind a card. */
export function OrdersListDialog({ title, orders, onClose }: { title: string; orders: HomeOrder[]; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <DialogFrame onClose={onClose} labelledBy="home-orders-list-title"
      overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
      panelClassName="bg-surface w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-orders-list-title" className="text-lg font-black text-content">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted"><X size={20} /></button>
      </div>
      <ul className="space-y-1.5">
        {orders.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border border-border">
            <span className="font-black text-content tabular-nums">#{o.orderNumber}</span>
            <span className="font-bold text-content">{o.customerName}</span>
            {o.deliveryDate && <span className="text-sm text-content-muted">{dateText(o.deliveryDate)}</span>}
            {(Number(o.remainingAmount) || 0) > 0 && <span className="ms-auto font-black text-content"><PriceDisplay amount={Number(o.remainingAmount)} /></span>}
          </li>
        ))}
      </ul>
    </DialogFrame>
  );
}
