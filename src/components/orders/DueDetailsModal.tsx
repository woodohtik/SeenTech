import { AlertCircle, X } from 'lucide-react';
import { motion } from 'motion/react';
import { isRtlLang, localeOf } from '../../lib/direction';
import { getOrderStatusDisplay } from '../orderStatusConfig';
import type { Customer, Order } from '../../types';
import type { TFunction, i18n } from 'i18next';
import type { JSX } from 'react';
import type { WorkflowStage } from '../../types/expansion';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface DueDetailsModalProps {
  setDueDetailsCustomer: React.Dispatch<React.SetStateAction<Customer | null>>;
  t: TFunction<"translation", undefined>;
  i18n: i18n;
  dueDetailsCustomer: Customer;
  money: (amount: number | null | undefined) => JSX.Element;
  unpaidOrders: Order[];
  openDetails: (order: Order) => void;
  workflowStages: WorkflowStage[];
}

export default function DueDetailsModal({ setDueDetailsCustomer, t, i18n, dueDetailsCustomer, money, unpaidOrders, openDetails, workflowStages }: DueDetailsModalProps) {
  return (
    <div className="fixed inset-0 z-[100] flex items-end main-900:items-center justify-center main-900:p-4 overflow-hidden">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setDueDetailsCustomer(null)}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={t('orders.due_details_title')}
        initial={{ y: '100%', opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="relative w-full max-w-lg rounded-t-3xl main-900:rounded-3xl shadow-2xl z-10 overflow-hidden bg-surface border border-border flex flex-col max-h-[85vh]"
        dir={isRtlLang(i18n.language) ? "rtl" : "ltr"}
      >
        <div className="flex items-center justify-between p-6 border-b border-border bg-brand/5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-danger text-white rounded-2xl shrink-0 shadow-sm animate-pulse">
              <AlertCircle size={20} />
            </div>
            <div>
              <h3 className="text-lg font-black text-content">
                {t('orders.due_details_title')}
              </h3>
              <p className="text-sm text-content-muted mt-0.5 font-bold">
                {dueDetailsCustomer.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDueDetailsCustomer(null)}
            aria-label={t('common.close')}
            className="p-2 hover:bg-surface-muted rounded-full transition-colors shadow-sm text-content-muted"
          >
            <X size={20} />
          </button>
        </div>
    
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="p-4 bg-danger/10 border border-danger/20 rounded-2xl flex justify-between items-center">
            <span className="font-bold text-sm text-danger">{t('orders.total_customer_dues')}</span>
            <span className="font-mono font-black text-xl text-danger">
              {money(unpaidOrders.filter(o => o.customerId === dueDetailsCustomer.id).reduce((sum, o) => sum + (o.remainingAmount || 0), 0))}
            </span>
          </div>
    
          <div className="space-y-3">
            <h4 className="font-black text-sm text-content-muted px-1">
              {t('orders.unpaid_orders_list')}
            </h4>
    
            <div className="space-y-2.5 max-h-[40vh] overflow-y-auto pr-1">
              {unpaidOrders.filter(o => o.customerId === dueDetailsCustomer.id).map(o => (
                <div 
                  key={o.id} 
                  onClick={() => {
                    setDueDetailsCustomer(null);
                    openDetails(o);
                  }}
                  className="p-4 bg-surface-muted border border-border rounded-2xl hover:border-brand/40 hover:bg-brand/5 cursor-pointer transition-all flex justify-between items-center gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-sm text-content">
                        #{o.orderNumber || o.id.slice(-6).toUpperCase()}
                      </span>
                      <span className="text-sm bg-brand/10 text-brand px-2 py-0.5 rounded-full font-bold">
                        {t(getOrderStatusDisplay(o.status, workflowStages).labelKey)}
                      </span>
                    </div>
                    <p className="text-sm text-content-muted font-bold">
                      {new Date(o.orderDate).toLocaleDateString(localeOf(i18n.language))}
                    </p>
                  </div>
    
                  <div className="text-left rtl:text-right space-y-0.5">
                    <div className="text-sm text-content-muted font-bold">
                      {t('orders.remaining_label')}
                    </div>
                    <div className="font-mono font-black text-base text-danger">
                      {money(o.remainingAmount)}
                    </div>
                    <div className="text-sm text-content-muted font-bold">
                      {t('common.total')}: {money(o.totalAmount)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
    
        <div className="p-6 border-t border-border bg-surface-muted flex justify-end">
          <button
            type="button"
            onClick={() => setDueDetailsCustomer(null)}
            className="px-5 py-2.5 bg-surface border border-border text-content-muted hover:bg-surface-muted rounded-xl transition-all font-black text-sm"
          >
            {t('sales.close')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
