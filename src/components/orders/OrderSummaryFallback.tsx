import { useRef } from 'react';
import { Printer, Receipt, X } from 'lucide-react';
import { motion } from 'motion/react';
import { isRtlLang } from '../../lib/direction';
import InvoiceWaitNote from './InvoiceWaitNote';
import { useInvoiceWindowFocus } from './useInvoiceWindowFocus';
import type { TFunction, i18n } from 'i18next';
import type { Order } from '../../types';
import type { JSX } from 'react';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface OrderSummaryFallbackProps {
  i18n: i18n;
  t: TFunction<"translation", undefined>;
  setShowOrderSummaryFallback: React.Dispatch<React.SetStateAction<boolean>>;
  order: Order;
  money: (amount: number | null | undefined) => JSX.Element;
  canIssueInvoice: boolean;
  isIssuingInvoice: boolean;
  handleIssueInvoice: () => Promise<void>;
  toastError: (messageOrError: unknown, description?: string | undefined) => void;
  /** The shop issues tax invoices: say why this order has none yet. */
  taxOn?: boolean;
}

export default function OrderSummaryFallback({ i18n, t, setShowOrderSummaryFallback, order, money, canIssueInvoice, isIssuingInvoice, handleIssueInvoice, toastError, taxOn = true }: OrderSummaryFallbackProps) {
  const panel = useRef<HTMLDivElement>(null);
  useInvoiceWindowFocus(panel, () => setShowOrderSummaryFallback(false));
  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md overflow-y-auto font-sans">
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t('orders.saved_screen.doc_receipt')}
        tabIndex={-1}
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 20 }}
        className="outline-none relative w-full max-w-sm rounded-3xl bg-surface shadow-2xl flex flex-col my-auto border border-border overflow-hidden text-start"
        dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center justify-between p-6 border-b border-border bg-brand/5 shrink-0">
          <h2 className="text-lg font-black text-content">{t('orders.order_details')}</h2>
          <button
            onClick={() => setShowOrderSummaryFallback(false)}
            aria-label={t('common.close')}
            className="p-2 hover:bg-surface-muted rounded-full transition-colors text-content-muted"
          >
            <X size={20} />
          </button>
        </div>
        <div id={`order-summary-fallback-${order.id}`} className="p-6 space-y-3 text-sm">
          {taxOn && <InvoiceWaitNote paid={Number(order.paidAmount) || 0} />} {/* why there is no tax invoice yet (seen-order-invoice-partial-payment-task.md) */}
          <div className="flex justify-between"><span className="text-content-muted">{t('pos.customer_name')}</span><span className="font-bold">{order.customerName}</span></div>
          <div className="border-t border-border pt-3 flex justify-between items-center">
            <span className="text-content-muted">{t('orders.grand_total')}</span>
            <span className="font-black">{money(order.totalAmount)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-content-muted">{t('pos.paid_amount')}</span>
            <span className="font-black text-success">{money(order.paidAmount)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-content-muted">{t('orders.remaining_amount')}</span>
            <span className="font-black text-danger">{money(order.remainingAmount)}</span>
          </div>
        </div>
        <div className="p-6 pt-0 flex flex-col gap-3">
          {canIssueInvoice && (
            <button
              type="button"
              disabled={isIssuingInvoice}
              onClick={handleIssueInvoice}
              className="w-full py-3 bg-success text-white rounded-xl font-black text-sm hover:bg-success/90 transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Receipt size={18} />
              {isIssuingInvoice ? t('common.loading') : t('tax_invoices.issue_invoice', 'إصدار فاتورة ضريبية')}
            </button>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              data-invoice-print
              onClick={async () => {
                try {
                  const { printElementDetailed, getConfiguredPaperSize } = await import('../../utils/printManager');
                  const res = await printElementDetailed(`order-summary-fallback-${order.id}`, {
                    paperSize: getConfiguredPaperSize('80mm'),
                    title: t('orders.order_details'),
                  });
                  if (!res.ok) toastError(res);
                } catch (e) {
                  console.error('[Orders] خطأ الطباعة:', e);
                  window.print();
                }
              }}
              className="flex-1 py-3 bg-brand text-white rounded-xl font-black text-sm hover:bg-brand/90 transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Printer size={18} />
              {t('tax_invoices.print')}
            </button>
            <button
              type="button"
              onClick={() => setShowOrderSummaryFallback(false)}
              className="px-5 py-3 bg-surface-muted text-content-muted rounded-xl font-bold text-sm hover:bg-border/60 transition-colors cursor-pointer"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
