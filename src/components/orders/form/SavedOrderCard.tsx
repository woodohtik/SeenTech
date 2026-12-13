import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Download, Paperclip, Plus, Printer, Receipt, Share2, Wallet } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { PriceDisplay } from '../../PriceDisplay';
import { payState } from '../../../utils/paymentStatus';
import { PAY_STATES } from './paymentMethods';
import type { TaxInvoiceActions } from '../../printing/TaxInvoiceModal';

/**
 * seen-order-invoice-partial-payment-task.md, phase 3-B: the side of the screen after a save that says what
 * happened and what comes next (docs/tasks/reference/seen-order-saved-invoice-left-mockup.html).
 * - The card: ✓ and the order's number; the customer, the pieces and the date; the total, paid and left in
 *   large figures; the state of payment, worked out as on the form (phase 1).
 * - `note`: why there is no invoice yet (InvoiceWaitNote, boxed), when there is none.
 * - The buttons: one large first («طباعة الفاتورة», «طباعة الإيصال», or «افتح الوردية وسجّل العربون» for a
 *   deposit left out); with an invoice, WhatsApp, PDF and attach; then «طلب جديد» and «تم».
 * The invoice's buttons call the invoice's own print, PDF, WhatsApp and attach (TaxInvoiceDocument's
 * `actionsRef`): only where they sit has changed.
 */
const BTN = 'inline-flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-2 text-sm font-bold @sm:gap-2 @sm:px-4 @sm:text-[15px] text-content transition-colors hover:bg-surface-muted disabled:opacity-60';
const FIRST = 'min-h-[54px] border-brand bg-brand font-heading text-base font-black @sm:text-[17px] text-white hover:bg-brand/90';
const CHIP = { unpaid: 'bg-brand/10 text-brand', partial: 'bg-[var(--seen-warning-bg)] text-warning', paid: 'bg-[var(--seen-success-bg)] text-success' } as const;

/** «ثوب» for one, «ثوب × 2» for more, each kind once. */
export function piecesText(items: any[]): string {
  const byKind = new Map<string, number>();
  for (const item of items || []) {
    const kind = String(item?.garmentType || item?.garment_type || item?.name || '').trim();
    if (kind) byKind.set(kind, (byKind.get(kind) || 0) + (Math.max(1, Number(item?.quantity) || 1)));
  }
  return [...byKind].map(([kind, n]) => (n === 1 ? kind : `${kind} × ${n}`)).join('، ');
}

export default function SavedOrderCard({ order, items, note, invoice, onPrint, onRecord, busy, onNewOrder, onDone }: {
  order: Record<string, any>;
  items: any[];
  note?: React.ReactNode;
  /** The tax invoice beside it: its own buttons. */
  invoice?: React.RefObject<TaxInvoiceActions | null>;
  /** The receipt's print. */
  onPrint: () => void;
  /** A deposit left out: open the shift and record it. */
  onRecord?: () => void;
  busy?: boolean;
  onNewOrder?: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const total = Number(order.total_amount) || 0;
  const paid = Number(order.paid_amount) || 0;
  const left = Math.max(0, total - paid);
  const state = payState(total, paid);
  const stateInfo = PAY_STATES.find((s) => s.id === state)!;
  const fact = (label: string, value: React.ReactNode, ltr?: boolean) => (
    <div className="min-w-0 rounded-xl bg-surface-muted px-2.5 py-2 @sm:px-3 @sm:py-2.5">
      <dt className="text-sm text-content-muted">{label}</dt>
      <dd className="break-words text-sm font-bold @sm:text-[15px]" dir={ltr ? 'ltr' : undefined}>{value}</dd>
    </div>
  );
  const money = (label: string, amount: number, tone?: string) => (
    <div className="min-w-0 px-1.5 py-3 text-center [&+&]:border-s [&+&]:border-border @sm:px-3">
      <dt className="text-sm text-content-muted">{label}</dt>
      <dd className={cn('font-heading text-base font-black @sm:text-[22px]', tone)}><PriceDisplay amount={amount} /></dd>
    </div>
  );
  const act = invoice ? () => invoice.current : () => null;

  return (
    <>
      <div className="rounded-[18px] border border-border bg-surface p-5 text-content">
        <div className="flex items-center gap-3.5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[var(--seen-success-bg)] text-success"><Check size={26} aria-hidden="true" /></div>
          <div className="min-w-0">
            <h2 className="font-heading text-[22px] font-black">{t('orders.saved_screen.title')}</h2>
            {order.order_number && (
              <p className="text-sm text-content-muted">{t('orders.saved_screen.order_number')} <span dir="ltr" className="font-bold">#{order.order_number}</span></p>
            )}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2.5">
          {fact(t('common.customer'), order.customer_name)}
          {fact(t('orders.saved_screen.pieces'), piecesText(items))}
          {fact(t('orders.saved_screen.delivery'), String(order.delivery_date || '').slice(0, 10), true)}
        </dl>
        <dl className="mt-3 grid grid-cols-3 overflow-hidden rounded-[14px] border border-border">
          {money(t('orders.saved_screen.total'), total)}
          {money(t('orders.saved_screen.paid'), paid)}
          {money(t('orders.saved_screen.remaining'), left, left > 0.005 ? 'text-warning' : undefined)}
        </dl>
        <div className="mt-3 flex items-center justify-between gap-2 text-sm text-content-muted">
          <span>{t('orders.saved_screen.pay_state')}</span>
          <span data-saved-pay-state={state} className={cn('inline-flex items-center rounded-full px-3 py-0.5 text-sm font-bold', CHIP[state])}>
            {t(stateInfo.shortKey || stateInfo.labelKey)}
          </span>
        </div>
      </div>

      {note}

      <div data-saved-actions className="sticky bottom-0 grid gap-2.5 bg-surface-muted/95 py-2.5 backdrop-blur main-900:static main-900:bg-transparent main-900:py-0 main-900:backdrop-blur-none">
        {onRecord && (
          <button type="button" onClick={onRecord} disabled={busy} className={cn(BTN, FIRST)}>
            <Wallet size={18} aria-hidden="true" />{busy ? t('common.loading') : t('orders.invoice_wait.open_shift_record')}
          </button>
        )}
        {invoice ? (
          <>
            <button type="button" onClick={() => void act()?.print()} className={cn(BTN, !onRecord && FIRST)}>
              <Printer size={18} aria-hidden="true" />{t('orders.saved_screen.print_invoice')}
            </button>
            {/* «طباعة إيصال» (seen-simplified-invoice-no-trn-task.md, phase 4): the same sale, the total only. */}
            <button type="button" data-print-receipt onClick={() => void act()?.printReceipt()} className={BTN}>
              <Receipt size={18} aria-hidden="true" />{t('tax_invoices.print_receipt', 'طباعة إيصال')}
            </button>
            <div className="grid grid-cols-2 gap-2.5 main-900:grid-cols-3">
              <button type="button" onClick={() => act()?.shareWhatsApp()} className={cn(BTN, 'col-span-2 border-[#25D366] bg-[#25D366] text-[#0B3D1F] hover:bg-[#20ba56] main-900:col-span-1')}>
                <Share2 size={18} aria-hidden="true" />{t('orders.saved_screen.whatsapp')}
              </button>
              <button type="button" onClick={() => void act()?.downloadPdf()} className={BTN}>
                <Download size={18} aria-hidden="true" />{t('orders.saved_screen.pdf')}
              </button>
              <button type="button" onClick={() => void act()?.attachPdf()} className={BTN}>
                <Paperclip size={18} aria-hidden="true" />{t('orders.saved_screen.attach_pdf')}
              </button>
            </div>
          </>
        ) : (
          <button type="button" onClick={onPrint} className={cn(BTN, !onRecord && FIRST)}>
            <Printer size={18} aria-hidden="true" />{t('orders.receipt_print')}
          </button>
        )}
        <div className={cn('grid gap-2.5', onNewOrder ? 'grid-cols-2' : 'grid-cols-1')}>
          {onNewOrder && (
            <button type="button" onClick={onNewOrder} className={BTN}><Plus size={18} aria-hidden="true" />{t('orders.saved_screen.new_order')}</button>
          )}
          <button type="button" onClick={onDone} className={BTN}>{t('orders.saved_done')}</button>
        </div>
      </div>
    </>
  );
}
