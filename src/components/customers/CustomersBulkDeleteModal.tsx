import { AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Customers.tsx. */
interface CustomersBulkDeleteModalProps {
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  selectedCustomerIds: string[];
  handleBulkDelete: () => Promise<void>;
  setIsBulkDeleteModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function CustomersBulkDeleteModal({ isRtl, t, selectedCustomerIds, handleBulkDelete, setIsBulkDeleteModalOpen }: CustomersBulkDeleteModalProps) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-surface p-6 main-640:p-8 rounded-3xl border border-border shadow-2xl max-w-md w-full text-start space-y-6"
        dir={isRtl ? "rtl" : "ltr"}
      >
        <div className="flex items-center gap-4 text-danger">
          <div className="p-3 bg-danger/10 rounded-2xl">
            <AlertCircle size={32} />
          </div>
          <div>
            <h3 className="text-xl font-black text-content">{t('customers.bulk_delete_title')}</h3>
            <p className="text-sm text-content-muted mt-1 font-medium">{t('customers.irreversible_action')}</p>
          </div>
        </div>
    
        <p className="text-sm font-bold text-content leading-relaxed">
          {t('customers.bulk_delete_confirm', { count: selectedCustomerIds.length })}
        </p>
    
        <div className="flex gap-3 pt-2">
          <button
            onClick={handleBulkDelete}
            className="flex-1 bg-danger hover:bg-danger/90 text-white py-3 rounded-xl font-bold text-sm transition-all shadow-lg shadow-danger/20 cursor-pointer"
          >
            {t('customers.confirm_bulk_delete')}
          </button>
          <button
            onClick={() => setIsBulkDeleteModalOpen(false)}
            className="px-6 py-3 bg-surface-muted text-content font-bold text-sm hover:bg-surface border border-border rounded-xl transition-all cursor-pointer"
          >
            {t('common.cancel')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
