import React from 'react';
import { Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PriceDisplay } from '../../PriceDisplay';

export interface SavedOrder { order: Record<string, any>; queuedOffline: boolean; depositSkipped: boolean }

/**
 * The summary after an order is saved, with «طباعة الإيصال» -- moved out of
 * TailoringOrderForm as it was (seen-remove-pos-mens-tailoring-task.md, phase 3).
 * It used to show only for an order started from the selling screen; it shows
 * after every order now. An order saved with no network gets the same summary,
 * with «ينرسل لما يرجع النت». «تم» goes back to where the order was started.
 */
export default function OrderSavedSummary({ saved, title, fallbackItems, isRtl, onPrint, onDone }: {
  saved: SavedOrder;
  /** The receipt's heading, in the shop's own terms. */
  title: string;
  /** The form's pieces, for an order whose saved copy carries none. */
  fallbackItems: any[];
  isRtl: boolean;
  onPrint: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-3 pb-4" data-order-saved>
      <div id="tailoring-order-receipt" className="min-h-0 w-full max-w-md overflow-y-auto bg-surface border border-border rounded-2xl p-5 space-y-4 text-content" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="text-center space-y-1">
          <h4 className="text-lg font-black">{title}</h4>
          {saved.order.order_number && (
            <p className="text-sm font-bold text-content-muted" dir="ltr">{saved.order.order_number}</p>
          )}
          {saved.queuedOffline && (
            <p className="text-sm font-bold text-warning" data-order-saved-offline>{t('orders.order_queued_offline_title', 'سُجِّل الطلب محلياً')} · {t('orders.saved_offline_sends_later')}</p>
          )}
        </div>
        <dl className="text-sm space-y-1.5">
          <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('common.customer')}</dt><dd className="font-black">{saved.order.customer_name}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.expected_delivery_date')}</dt><dd className="font-black" dir="ltr">{String(saved.order.delivery_date || '').slice(0, 10)}</dd></div>
        </dl>
        <ul className="border-y border-border py-3 space-y-2 text-sm">
          {(saved.order.items as any[] || fallbackItems || []).map((item: any, idx: number) => (
            <li key={idx} className="flex justify-between gap-3">
              <span className="font-bold">{item.garmentType} × {item.quantity}</span>
              <span className="font-black"><PriceDisplay amount={Number(item.price) * Number(item.quantity)} /></span>
            </li>
          ))}
        </ul>
        <dl className="text-sm space-y-1.5">
          {Number(saved.order.discount_amount) > 0 && (
            <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.discount_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(saved.order.discount_amount)} /></dd></div>
          )}
          {Number(saved.order.tax_amount) > 0 && (
            <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.vat_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(saved.order.tax_amount)} /></dd></div>
          )}
          <div className="flex justify-between gap-3 text-base"><dt className="font-black">{t('orders.grand_total')}</dt><dd className="font-black"><PriceDisplay amount={Number(saved.order.total_amount)} /></dd></div>
          <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.amount_paid')}</dt><dd className="font-black"><PriceDisplay amount={Number(saved.order.paid_amount)} /></dd></div>
          <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.remaining_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(saved.order.total_amount) - Number(saved.order.paid_amount)} /></dd></div>
        </dl>
      </div>
      {saved.depositSkipped && (
        <p role="alert" className="w-full max-w-md shrink-0 text-sm font-bold text-warning bg-[var(--seen-warning-bg)] border border-warning/20 rounded-xl p-3">
          {t('orders.deposit_needs_shift_desc')}
        </p>
      )}
      <div className="flex w-full max-w-md shrink-0 flex-wrap gap-3">
        <button type="button" onClick={onPrint} className="flex-1 min-w-[140px] bg-brand text-white py-3 rounded-xl font-bold hover:bg-brand/90 transition-colors flex items-center justify-center gap-2">
          <Printer size={18} /> {t('orders.receipt_print')}
        </button>
        <button type="button" onClick={onDone} className="flex-1 min-w-[140px] border border-border py-3 rounded-xl font-bold text-content hover:bg-surface-muted transition-colors">
          {t('orders.saved_done')}
        </button>
      </div>
    </div>
  );
}
