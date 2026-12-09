import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PriceDisplay } from '../../PriceDisplay';
import InvoiceWaitNote from '../InvoiceWaitNote';
import { fetchTaxInvoiceForOrder } from '../../../services/taxInvoiceService';
import { useToast } from '../../../contexts/ToastContext';
import { recordSkippedDeposit, type SkippedDeposit } from './recordSkippedDeposit';
import type { ShiftGate } from '../../shift/useShiftGate';
import type { TaxInvoice, Tenant } from '../../../types';

const TaxInvoiceDocument = lazy(() => import('../../printing/TaxInvoiceModal').then((m) => ({ default: m.TaxInvoiceDocument })));

export interface SavedOrder {
  order: Record<string, any>;
  queuedOffline: boolean;
  depositSkipped: boolean;
  /** The deposit typed but left out for want of an open shift (Q3), to record from here. */
  skipped?: SkippedDeposit;
}

/**
 * The summary after an order is saved, with «طباعة الإيصال» -- moved out of
 * TailoringOrderForm as it was (seen-remove-pos-mens-tailoring-task.md, phase 3).
 * It used to show only for an order started from the selling screen; it shows
 * after every order now. An order saved with no network gets the same summary,
 * with «ينرسل لما يرجع النت». «تم» goes back to where the order was started.
 *
 * seen-order-invoice-partial-payment-task.md, phase 3: an order with a tax invoice shows the invoice itself
 * (print, PDF, WhatsApp) -- it is issued with the first amount received. Without one, the receipt and a clear
 * line why: nothing paid yet, or the deposit left out for want of a shift, with «افتح الوردية وسجّل العربون».
 */
export default function OrderSavedSummary({ saved, title, fallbackItems, isRtl, onPrint, onDone, tenantId, taxOn = false, shift }: {
  saved: SavedOrder;
  /** The receipt's heading, in the shop's own terms. */
  title: string;
  /** The form's pieces, for an order whose saved copy carries none. */
  fallbackItems: any[];
  isRtl: boolean;
  onPrint: () => void;
  onDone: () => void;
  tenantId?: string;
  /** The shop issues tax invoices. */
  taxOn?: boolean;
  /** Opens the shift for a left-out deposit. */
  shift?: Pick<ShiftGate, 'ensure' | 'currentShiftId'>;
}) {
  const { t } = useTranslation();
  const { error: toastError } = useToast();
  const [order, setOrder] = useState(saved.order);
  const [skipped, setSkipped] = useState(saved.skipped);
  // Left out, by the save's own window or by the database (`deposit_skipped`), until it is recorded here.
  const [left, setLeft] = useState(!!saved.skipped || saved.depositSkipped);
  const [busy, setBusy] = useState(false);
  const [invoice, setInvoice] = useState<{ invoice: TaxInvoice; tenant: Tenant } | null>(null);
  const paid = Number(order.paid_amount) || 0;

  // The invoice of this order only, read after each amount received; never one left from another order.
  useEffect(() => {
    setInvoice(null);
    if (!taxOn || !tenantId || saved.queuedOffline || !order.id || !(paid > 0)) return;
    let live = true;
    fetchTaxInvoiceForOrder(tenantId, order.id).then((r) => { if (live) setInvoice(r); }).catch(() => undefined);
    return () => { live = false; };
  }, [taxOn, tenantId, saved.queuedOffline, order.id, paid]);

  const recordDeposit = async () => {
    if (!skipped || !shift) return;
    setBusy(true);
    try {
      if (await shift.ensure() !== 'open') return;
      const method = t(`common.payment_methods.${skipped.method}`);
      const r = await recordSkippedDeposit(order.id, skipped, shift.currentShiftId(), t('orders.payment_note', { amount: skipped.amount, method }));
      setOrder((o) => ({ ...o, paid_amount: r.paidAmount, remaining_amount: r.remainingAmount }));
      setSkipped(undefined);
      setLeft(false);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  if (invoice) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center gap-3 pb-4" data-order-saved data-order-saved-invoice>
        <div className="min-h-0 w-full max-w-md overflow-y-auto">
          <Suspense fallback={null}><TaxInvoiceDocument order={invoice.invoice} tenant={invoice.tenant} onClose={onDone} /></Suspense>
        </div>
        <button type="button" onClick={onDone} className="w-full max-w-md shrink-0 border border-border py-3 rounded-xl font-bold text-content hover:bg-surface-muted transition-colors">
          {t('orders.saved_done')}
        </button>
      </div>
    );
  }
  const waiting = left || (taxOn && !saved.queuedOffline);
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-3 pb-4" data-order-saved>
      <div id="tailoring-order-receipt" className="min-h-0 w-full max-w-md overflow-y-auto bg-surface border border-border rounded-2xl p-5 space-y-4 text-content" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="text-center space-y-1">
          <h4 className="text-lg font-black">{title}</h4>
          {order.order_number && (
            <p className="text-sm font-bold text-content-muted" dir="ltr">{order.order_number}</p>
          )}
          {saved.queuedOffline && (
            <p className="text-sm font-bold text-warning" data-order-saved-offline>{t('orders.order_queued_offline_title', 'سُجِّل الطلب محلياً')} · {t('orders.saved_offline_sends_later')}</p>
          )}
        </div>
        <dl className="text-sm space-y-1.5">
          <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('common.customer')}</dt><dd className="font-black">{order.customer_name}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.expected_delivery_date')}</dt><dd className="font-black" dir="ltr">{String(order.delivery_date || '').slice(0, 10)}</dd></div>
        </dl>
        <ul className="border-y border-border py-3 space-y-2 text-sm">
          {(order.items as any[] || fallbackItems || []).map((item: any, idx: number) => (
            <li key={idx} className="flex justify-between gap-3">
              <span className="font-bold">{item.garmentType} × {item.quantity}</span>
              <span className="font-black"><PriceDisplay amount={Number(item.price) * Number(item.quantity)} /></span>
            </li>
          ))}
        </ul>
        <dl className="text-sm space-y-1.5">
          {Number(order.discount_amount) > 0 && (
            <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.discount_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.discount_amount)} /></dd></div>
          )}
          {Number(order.tax_amount) > 0 && (
            <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.vat_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.tax_amount)} /></dd></div>
          )}
          <div className="flex justify-between gap-3 text-base"><dt className="font-black">{t('orders.grand_total')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.total_amount)} /></dd></div>
          <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.amount_paid')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.paid_amount)} /></dd></div>
          <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.remaining_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.total_amount) - Number(order.paid_amount)} /></dd></div>
        </dl>
      </div>
      {waiting && (
        <InvoiceWaitNote className="w-full max-w-md shrink-0" paid={paid} skipped={left}
          onRecord={skipped && shift ? () => void recordDeposit() : undefined} busy={busy} />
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
