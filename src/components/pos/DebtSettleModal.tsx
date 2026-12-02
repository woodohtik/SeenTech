import { X, AlertTriangle } from 'lucide-react';
import { motion } from 'motion/react';
import { PriceDisplay } from '../PriceDisplay';
import type { TFunction } from 'i18next';
import type { Customer } from '../../types';
import type { DebtOrderSummary } from './debtOrderSummary';
import { dateText } from '../../lib/dateText';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface DebtSettleModalProps {
  shouldReduceMotion: boolean | null;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  selectedCustomer: Customer;
  setIsDebtModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  debtOrdersLoading: boolean;
  debtOrders: DebtOrderSummary[];
  customerUnpaidBalance: number;
  handleSettleAllDebt: () => Promise<void>;
  isSettlingAllDebt: boolean;
  debtPayAmounts: Record<string, number>;
  setDebtPayAmounts: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  handleSettleDebtOrder: (order: DebtOrderSummary) => Promise<void>;
  settlingOrderId: string | null;
}

export default function DebtSettleModal({ shouldReduceMotion, isRtl, t, selectedCustomer, setIsDebtModalOpen, debtOrdersLoading, debtOrders, customerUnpaidBalance, handleSettleAllDebt, isSettlingAllDebt, debtPayAmounts, setDebtPayAmounts, handleSettleDebtOrder, settlingOrderId }: DebtSettleModalProps) {
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md overflow-y-auto font-sans">
      <motion.div
        initial={shouldReduceMotion ? false : { scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? undefined : { scale: 0.95, opacity: 0, y: 20 }}
        transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', damping: 25, stiffness: 200 }}
        className="relative w-full max-w-lg rounded-3xl bg-surface shadow-2xl flex flex-col my-auto border border-border overflow-hidden text-start max-h-[85vh]"
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-6 border-b border-border bg-surface shrink-0 bg-danger/5">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-[var(--seen-danger-bg)] text-danger rounded-2xl shrink-0 shadow-sm">
              <AlertTriangle size={24} />
            </div>
            <div>
              <h2 className="text-lg font-black text-content">{t('pos.settle_debt')}</h2>
              <p className="text-sm font-bold text-content-muted mt-0.5">{selectedCustomer.name}</p>
            </div>
          </div>
          <button
            onClick={() => setIsDebtModalOpen(false)}
            aria-label={t('common.close')}
            className="p-2 hover:bg-surface-muted rounded-full transition-colors text-content-muted"
          >
            <X size={20} />
          </button>
        </div>
    
        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {debtOrdersLoading ? (
            <p className="text-center text-sm font-bold text-content-muted py-8">{t('common.loading')}</p>
          ) : debtOrders.length === 0 ? (
            <p className="text-center text-sm font-bold text-content-muted py-8">{t('pos.no_previous_due')}</p>
          ) : (
            <>
              <div className="flex items-center justify-between bg-danger/10 border border-danger/20 p-4 rounded-2xl">
                <span className="text-sm font-black text-danger">{t('pos.total_due')}</span>
                <span className="font-mono font-black text-xl text-danger">
                  <PriceDisplay amount={customerUnpaidBalance} />
                </span>
              </div>
              <button
                type="button"
                onClick={handleSettleAllDebt}
                disabled={isSettlingAllDebt}
                className="w-full py-3 bg-brand text-white rounded-xl font-black text-sm hover:bg-brand/90 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSettlingAllDebt ? t('common.processing') : t('pos.settle_all_debt')}
              </button>
    
              <div className="space-y-3">
                {debtOrders.map(order => (
                  <div key={order.id} className="p-4 bg-surface-muted/50 border border-border rounded-2xl space-y-2.5">
                    <div className="flex justify-between items-center text-sm font-bold text-content-muted">
                      <span>{t('staff.order_number', { number: order.orderNumber })}</span>
                      <span>{dateText(order.orderDate)}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-content-muted">{t('orders.remaining_amount')}</span>
                      <span className="font-black text-danger"><PriceDisplay amount={order.remainingAmount} /></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={order.remainingAmount}
                        value={debtPayAmounts[order.id] ?? order.remainingAmount}
                        onChange={(e) => setDebtPayAmounts(prev => ({ ...prev, [order.id]: Number(e.target.value) || 0 }))}
                        className="w-28 bg-surface border border-border rounded-lg px-2.5 py-2 text-center font-bold tabular-nums focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSettleDebtOrder(order)}
                        disabled={settlingOrderId === order.id}
                        className="flex-1 py-2 bg-[var(--seen-danger-bg)] text-danger rounded-lg font-bold text-sm hover:bg-danger hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {settlingOrderId === order.id ? t('common.processing') : t('pos.settle_order')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
