import { X, CheckCircle2, Printer, Receipt } from 'lucide-react';
import { motion } from 'motion/react';
import { PriceDisplay } from '../PriceDisplay';
import type { TFunction } from 'i18next';
import type { FallbackPaymentReceipt } from './fallbackPaymentReceipt';
import { dateTimeText } from '../../lib/dateText';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface FallbackReceiptModalProps {
  shouldReduceMotion: boolean | null;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  setFallbackReceipt: React.Dispatch<React.SetStateAction<FallbackPaymentReceipt | null>>;
  fallbackReceipt: FallbackPaymentReceipt;
  canIssueInvoice: boolean;
  isIssuingInvoice: boolean;
  handleIssueInvoiceFromFallback: () => Promise<void>;
  toastError: (messageOrError: unknown, description?: string | undefined) => void;
}

export default function FallbackReceiptModal({ shouldReduceMotion, isRtl, t, setFallbackReceipt, fallbackReceipt, canIssueInvoice, isIssuingInvoice, handleIssueInvoiceFromFallback, toastError }: FallbackReceiptModalProps) {
  return (
    <div className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md overflow-y-auto font-sans">
      <motion.div
        initial={shouldReduceMotion ? false : { scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? undefined : { scale: 0.95, opacity: 0, y: 20 }}
        transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', damping: 25, stiffness: 200 }}
        className="relative w-full max-w-sm rounded-3xl bg-surface shadow-2xl flex flex-col my-auto border border-border overflow-hidden text-start"
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center justify-between p-6 border-b border-border bg-success/5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-[var(--seen-success-bg)] text-success rounded-2xl shrink-0 shadow-sm">
              <CheckCircle2 size={24} />
            </div>
            <h2 className="text-lg font-black text-content">{t('pos.payment_confirmation_title')}</h2>
          </div>
          <button
            onClick={() => setFallbackReceipt(null)}
            aria-label={t('common.close')}
            className="p-2 hover:bg-surface-muted rounded-full transition-colors text-content-muted"
          >
            <X size={20} />
          </button>
        </div>
    
        <div id="pos-fallback-receipt-print-area" className="p-6 space-y-3 text-sm">
          <p className="text-sm font-bold text-content-muted bg-surface-muted/60 p-2.5 rounded-lg">
            {t('pos.no_invoice_fallback_notice')}
          </p>
          <div className="flex justify-between"><span className="text-content-muted">{t('pos.customer_name')}</span><span className="font-bold">{fallbackReceipt.customerName}</span></div>
          <div className="flex justify-between"><span className="text-content-muted">{t('common.date')}</span><span className="font-bold">{dateTimeText(fallbackReceipt.issuedAt)}</span></div>
          <div className="border-t border-border pt-3 flex justify-between items-center">
            <span className="text-content-muted">{t('staff.order_number', { number: fallbackReceipt.orderNumber })}</span>
            <span className="font-black text-success"><PriceDisplay amount={fallbackReceipt.amountPaid} /></span>
          </div>
        </div>
    
        <div className="p-6 pt-0 flex flex-col gap-3">
          {canIssueInvoice && (
            <button
              type="button"
              disabled={isIssuingInvoice}
              onClick={handleIssueInvoiceFromFallback}
              className="w-full py-3 bg-success text-white rounded-xl font-black text-sm hover:bg-success/90 transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Receipt size={18} />
              {isIssuingInvoice ? t('common.loading') : t('tax_invoices.issue_invoice')}
            </button>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={async () => {
                try {
                  const { printElementDetailed, getConfiguredPaperSize } = await import('../../utils/printManager');
                  const res = await printElementDetailed('pos-fallback-receipt-print-area', {
                    paperSize: getConfiguredPaperSize('80mm'),
                    title: t('pos.payment_confirmation_title'),
                  });
                  if (!res.ok) toastError(res);
                } catch (e) {
                  console.error('[POS] خطأ طباعة تأكيد الدفع:', e);
                  window.print();
                }
              }}
              className="flex-1 py-3 bg-brand text-white rounded-xl font-black text-sm hover:bg-brand/90 transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Printer size={18} />
              {t('pos.receipt_print')}
            </button>
            <button
              type="button"
              onClick={() => setFallbackReceipt(null)}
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
