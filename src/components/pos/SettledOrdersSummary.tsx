import { X, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface SettledOrdersSummaryProps {
  shouldReduceMotion: boolean | null;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  setSettledOrdersSummary: React.Dispatch<React.SetStateAction<{ orderNumber: number; orderId: string; amountPaid: number; }[] | null>>;
  settledOrdersSummary: { orderNumber: number; orderId: string; amountPaid: number; }[];
  handleViewOrderInvoice: (orderId: string, fallback?: { orderNumber: number; amountPaid: number; } | undefined) => Promise<void>;
}

export default function SettledOrdersSummary({ shouldReduceMotion, isRtl, t, setSettledOrdersSummary, settledOrdersSummary, handleViewOrderInvoice }: SettledOrdersSummaryProps) {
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
            <h2 className="text-lg font-black text-content">{t('pos.debt_settled_all')}</h2>
          </div>
          <button
            onClick={() => setSettledOrdersSummary(null)}
            aria-label={t('common.close')}
            className="p-2 hover:bg-surface-muted rounded-full transition-colors text-content-muted"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-2">
          {settledOrdersSummary.map(o => (
            <button
              key={o.orderId}
              type="button"
              onClick={() => handleViewOrderInvoice(o.orderId, { orderNumber: o.orderNumber, amountPaid: o.amountPaid })}
              className="w-full flex items-center justify-between p-3 bg-surface-muted/50 border border-border rounded-xl font-bold text-sm hover:border-brand/50 transition-colors cursor-pointer"
            >
              <span>{t('staff.order_number', { number: o.orderNumber })}</span>
              <span className="text-brand text-sm">{t('tax_invoices.view_invoice')}</span>
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
