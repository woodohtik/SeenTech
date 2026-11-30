import { Trash2, X, FileSpreadsheet } from 'lucide-react';
import { motion } from 'motion/react';
import type { TFunction } from 'i18next';
import type { Customer } from '../../types';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Customers.tsx. */
interface CustomersBulkActionBarProps {
  selectedCustomerIds: string[];
  t: TFunction<"translation", undefined>;
  canExport: boolean;
  handleExportExcel: (targetCustomers?: Customer[] | undefined) => void;
  canDelete: boolean;
  setIsBulkDeleteModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedCustomerIds: React.Dispatch<React.SetStateAction<string[]>>;
}

export default function CustomersBulkActionBar({ selectedCustomerIds, t, canExport, handleExportExcel, canDelete, setIsBulkDeleteModalOpen, setSelectedCustomerIds }: CustomersBulkActionBarProps) {
  return (
    <motion.div
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 80, opacity: 0 }}
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-slate-900/95 backdrop-blur-md text-white px-5 py-3.5 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.3)] border border-white/10 flex items-center gap-4 max-w-2xl w-[92vw] main-640:w-auto justify-between"
    >
      <div className="flex items-center gap-3 shrink-0">
        <span className="bg-brand text-white font-black px-2.5 py-1 rounded-xl text-sm animate-pulse">
          {selectedCustomerIds.length}
        </span>
        <span className="text-sm font-black text-slate-200 truncate">
          {t('customers.selected_for_actions')}
        </span>
      </div>
    
      <div className="flex items-center gap-2 shrink-0">
        {canExport && (
        <button
          onClick={() => handleExportExcel()}
          className="bg-success hover:bg-success/90 text-white px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-all hover:scale-102 cursor-pointer border border-success/10 shadow-lg shadow-success/10"
          title={t('customers.export_selected_excel')}
        >
          <FileSpreadsheet size={14} />
          <span className="hidden main-640:inline">{t('customers.export_excel_short')}</span>
        </button>
        )}
    
        {canDelete && (
          <button
            onClick={() => setIsBulkDeleteModalOpen(true)}
            className="bg-danger hover:bg-danger/90 text-white px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-all hover:scale-102 cursor-pointer border border-danger/10 shadow-lg shadow-danger/10"
            title={t('customers.delete_selected_customers')}
          >
            <Trash2 size={14} />
            <span className="hidden main-640:inline">{t('customers.delete_selected_short')}</span>
          </button>
        )}
    
        <button
          onClick={() => setSelectedCustomerIds([])}
          className="p-2 hover:bg-white/10 rounded-xl text-slate-500 hover:text-white transition-colors cursor-pointer"
          title={t('credit_notes.cancel_selection')}
        >
          <X size={16} />
        </button>
      </div>
    </motion.div>
  );
}
