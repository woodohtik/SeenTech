import { TaxInvoiceDocument } from '../printing/TaxInvoiceModal';
import { motion } from 'motion/react';
import { isRtlLang } from '../../lib/direction';
import type { TaxInvoice, Tenant } from '../../types';
import type { i18n } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface InvoiceViewModalProps {
  setViewingInvoice: React.Dispatch<React.SetStateAction<{ invoice: TaxInvoice; tenant: Tenant; } | null>>;
  i18n: i18n;
  viewingInvoice: { invoice: TaxInvoice; tenant: Tenant; };
}

export default function InvoiceViewModal({ setViewingInvoice, i18n, viewingInvoice }: InvoiceViewModalProps) {
  return (
    <div className="fixed inset-0 z-[160] flex items-end main-900:items-center justify-center overflow-hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => setViewingInvoice(null)}
      />
      <motion.div
        initial={{ y: '100%', x: '100%' }}
        animate={{ y: 0, x: 0 }}
        exit={{ y: '100%', x: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-surface w-full main-900:w-[450px] main-720:h-auto main-900:h-full h-[90vh] shadow-2xl relative z-10 flex flex-col main-900:rounded-none rounded-t-3xl border-t main-900:border-t-0 main-900:border-r border-border overflow-hidden main-900:mr-auto main-720:max-w-md main-720:rounded-3xl main-720:mb-10 main-900:max-w-none main-900:mb-0 main-900:ml-0"
        dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      >
        <div className="flex-1 overflow-y-auto p-4 main-900:p-6">
          <TaxInvoiceDocument
            order={viewingInvoice.invoice}
            tenant={viewingInvoice.tenant}
            onClose={() => setViewingInvoice(null)}
          />
        </div>
      </motion.div>
    </div>
  );
}
