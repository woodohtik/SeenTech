import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PriceDisplay } from '../../PriceDisplay';
import InvoiceWaitNote from '../InvoiceWaitNote';
import SavedOrderCard from './SavedOrderCard';
import SavedOrderDocument from './SavedOrderDocument';
import { cn } from '../../../lib/utils';
import type { TaxInvoiceActions } from '../../printing/TaxInvoiceModal';
import { fetchTaxInvoiceForOrder } from '../../../services/taxInvoiceService';
import { markOrderSave } from '../../../services/tailoringOrderService';
import { fetchShopForInvoice } from '../../../services/invoiceShop';
import { savedOrderForInvoice, untaxedInvoiceView } from '../../printing/untaxedInvoiceData';
import UntaxedInvoiceNote from './UntaxedInvoiceNote';
import { InvoiceOrderNote } from '../../printing/InvoiceOrderNote';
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
 *
 * Phase 3-B: two columns once the content area allows (main-900, the A4 invoice main-1024), with no scroll of the page: the order and its buttons (SavedOrderCard)
 * on one side, the document itself (SavedOrderDocument) on the other, the left in Arabic. Narrower, one
 * column, the card first. The receipt is still #tailoring-order-receipt, printed by `onPrint` as before.
 *
 * seen-order-sheet-untaxed-invoice-task.md, phase 4: a shop with no tax gets «فاتورة» from the order itself (ق1), with
 * the invoice's buttons; the manager sees why under the card, with the way to the tax settings (ق2). An order saved
 * with no network still gets the receipt: it has no number yet.
 */
export default function OrderSavedSummary({ saved, title, fallbackItems, isRtl, onPrint, onDone, onNewOrder, tenantId, taxOn = false, manager = false, shift }: {
  saved: SavedOrder;
  /** The receipt's heading, in the shop's own terms. */
  title: string;
  /** The form's pieces, for an order whose saved copy carries none. */
  fallbackItems: any[];
  isRtl: boolean;
  onPrint: () => void;
  onDone: () => void;
  /** «طلب جديد»: the pick of a customer, for another order (phase 3-B). Left out where nothing opens one. */
  onNewOrder?: () => void;
  tenantId?: string;
  /** The shop issues tax invoices. */
  taxOn?: boolean;
  /** The owner or an admin: the line about a shop with no tax (ق2). */
  manager?: boolean;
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
  const [taxInvoice, setInvoice] = useState<{ invoice: TaxInvoice; tenant: Tenant } | null>(null);
  const [shop, setShop] = useState<Tenant | null>(null);
  const actions = useRef<TaxInvoiceActions | null>(null);
  const paid = Number(order.paid_amount) || 0;

  // The invoice of this order only, read after each amount received; never one left from another order.
  useEffect(() => {
    setInvoice(null);
    if (!taxOn || !tenantId || saved.queuedOffline || !order.id || !(paid > 0)) return;
    let live = true;
    fetchTaxInvoiceForOrder(tenantId, order.id).then((r) => { if (live) { setInvoice(r); markOrderSave('invoice_shown'); } }).catch(() => undefined);
    return () => { live = false; };
  }, [taxOn, tenantId, saved.queuedOffline, order.id, paid]);

  // A shop with no tax: the shop as its invoice prints it, read once; the «فاتورة» follows the order's own figures.
  // Only when the shop read has tax off too: a shop with tax never gets it, even if its settings were not read in time.
  const untaxedOn = !taxOn && !!tenantId && !saved.queuedOffline && !!order.id;
  useEffect(() => {
    if (!untaxedOn) return;
    let live = true;
    fetchShopForInvoice(tenantId!).then((r) => { if (live) setShop(r); }).catch(() => undefined);
    return () => { live = false; };
  }, [untaxedOn, tenantId]);
  const untaxedInvoice = useMemo(() => (untaxedOn ? untaxedInvoiceView(savedOrderForInvoice(order, tenantId!), shop) : null), [untaxedOn, shop, order, tenantId]);
  const invoice = taxInvoice ?? untaxedInvoice;
  const untaxed = !!(invoice && 'untaxed' in invoice);

  const recordDeposit = async () => {
    if (!skipped || !shift) return;
    setBusy(true);
    try {
      if (await shift.ensure() !== 'open') return;
      const method = t(`common.payment_methods.${skipped.parts ? 'split' : skipped.method}`);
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

  const waiting = left || (taxOn && !saved.queuedOffline);
  const items: any[] = (order.items as any[]) || fallbackItems || [];
  const wide = !!invoice?.invoice.isB2B;
  const docLabel = untaxed ? t('orders.saved_screen.doc_untaxed') : invoice ? t(wide ? 'orders.saved_screen.doc_b2b' : 'orders.saved_screen.doc_simplified') : t('orders.saved_screen.doc_receipt');
  const waitNote = (!invoice || untaxed) && waiting ? <InvoiceWaitNote boxed paid={paid} skipped={left} amount={skipped?.amount} /> : undefined;
  return (
    <div data-order-saved data-order-saved-invoice={invoice ? '' : undefined} data-saved-wide={wide ? '' : undefined} dir={isRtl ? 'rtl' : 'ltr'}
      className={cn('mx-auto grid min-h-0 w-full max-w-[1240px] flex-1 grid-cols-1 content-start gap-4 overflow-y-auto pb-4 text-start main-900:gap-5 main-1024:gap-6',
        // Two columns once they fit the content area: 340 + 400 from 900px; the A4 invoice's 520 from 1024px.
        wide ? 'main-1024:grid-cols-[minmax(340px,1fr)_minmax(520px,640px)] main-1024:grid-rows-[minmax(0,1fr)] main-1024:content-stretch main-1024:overflow-hidden'
          : 'main-900:grid-cols-[minmax(340px,1fr)_400px] main-900:grid-rows-[minmax(0,1fr)] main-900:content-stretch main-900:overflow-hidden')}>
      <section data-saved-card aria-label={t('orders.saved_screen.summary')} className="@container flex min-w-0 flex-col gap-3.5 main-900:min-h-0 main-900:overflow-y-auto">
        <SavedOrderCard order={order} items={items} invoice={invoice ? actions : undefined} onPrint={onPrint}
          onRecord={(!invoice || untaxed) && left && skipped && shift ? () => void recordDeposit() : undefined} busy={busy} onNewOrder={onNewOrder} onDone={onDone}
          note={untaxed && manager ? <>{waitNote}<UntaxedInvoiceNote /></> : waitNote} />
      </section>
      <SavedOrderDocument label={docLabel} size={wide ? 'A4' : '80mm'}>
        {invoice ? (
          <div className={wide ? 'w-full max-w-[600px]' : 'w-[320px] max-w-full'}>
            <Suspense fallback={null}><TaxInvoiceDocument order={invoice.invoice} tenant={invoice.tenant} onClose={onDone} controls="none" actionsRef={actions} untaxed={untaxed} /></Suspense>
          </div>
        ) : (
          <div id="tailoring-order-receipt" className="w-[320px] max-w-full space-y-4 bg-white p-5 text-[#111] shadow-[0_6px_24px_rgba(14,42,66,0.16)] print:shadow-none" dir={isRtl ? 'rtl' : 'ltr'}>
            <div className="text-center space-y-1">
              <h4 className="text-lg font-black">{title}</h4>
              {order.order_number && (
                <p className="text-sm font-bold text-[#444]" dir="ltr">{order.order_number}</p>
              )}
              {saved.queuedOffline && (
                <p className="text-sm font-bold text-warning" data-order-saved-offline>{t('orders.order_queued_offline_title', 'سُجِّل الطلب محلياً')} · {t('orders.saved_offline_sends_later')}</p>
              )}
            </div>
            <dl className="text-sm space-y-1.5">
              <div className="flex justify-between gap-3"><dt className="text-[#444] font-bold">{t('common.customer')}</dt><dd className="font-black">{order.customer_name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-[#444] font-bold">{t('orders.expected_delivery_date')}</dt><dd className="font-black" dir="ltr">{String(order.delivery_date || '').slice(0, 10)}</dd></div>
            </dl>
            <ul className="border-y border-dashed border-[#999] py-3 space-y-2 text-sm">
              {(order.items as any[] || fallbackItems || []).map((item: any, idx: number) => (
                <li key={idx} className="flex justify-between gap-3">
                  <span className="font-bold">{item.garmentType} × {item.quantity}</span>
                  <span className="font-black"><PriceDisplay amount={Number(item.price) * Number(item.quantity)} /></span>
                </li>
              ))}
            </ul>
            <dl className="text-sm space-y-1.5">
              {Number(order.discount_amount) > 0 && (
                <div className="flex justify-between gap-3"><dt className="text-[#444] font-bold">{t('orders.discount_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.discount_amount)} /></dd></div>
              )}
              {Number(order.tax_amount) > 0 && (
                <div className="flex justify-between gap-3"><dt className="text-[#444] font-bold">{t('orders.vat_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.tax_amount)} /></dd></div>
              )}
              <div className="flex justify-between gap-3 text-base"><dt className="font-black">{t('orders.grand_total')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.total_amount)} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-[#444] font-bold">{t('orders.amount_paid')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.paid_amount)} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-[#444] font-bold">{t('orders.remaining_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(order.total_amount) - Number(order.paid_amount)} /></dd></div>
            </dl>
            {/* No invoice yet, this is the customer's paper: the note on the invoice too (seen-order-invoice-note-task.md). */}
            {order.invoice_note && <div className="mt-2 pt-1 border-t border-dashed border-[#ccc]"><InvoiceOrderNote note={order.invoice_note} variant="roll" /></div>}
          </div>
        )}
      </SavedOrderDocument>
    </div>
  );
}
