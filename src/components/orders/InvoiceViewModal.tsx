import { useRef } from 'react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { TaxInvoiceDocument } from '../printing/TaxInvoiceModal';
import { contentReached } from '../../lib/shellLayout';
import { isRtlLang } from '../../lib/direction';
import type { OrderInvoiceView } from './orderInvoice';
import { useInvoiceWindowFocus } from './useInvoiceWindowFocus';

/**
 * The invoice's window: at the side on a computer, from below on a phone. One for the orders page, the order's
 * details and the customer's statement (it was written twice: here and inside Orders()).
 */
interface InvoiceViewModalProps {
  view: OrderInvoiceView;
  onClose: () => void;
  /** The area the list's quick print prints. */
  printAreaId?: string;
}

export default function InvoiceViewModal({ view, onClose, printAreaId }: InvoiceViewModalProps) {
  const { t, i18n } = useTranslation();
  const panel = useRef<HTMLDivElement>(null);
  useInvoiceWindowFocus(panel, onClose);
  const away = contentReached(900) ? { x: '100%', y: 0 } : { x: 0, y: '100%' };
  return (
    <div className="fixed inset-0 z-[160] flex items-end main-900:items-center justify-center overflow-hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t('orders.invoice')}
        tabIndex={-1}
        initial={away}
        animate={{ y: 0, x: 0 }}
        exit={away}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-surface w-full main-900:w-[450px] main-720:h-auto main-900:h-full h-[90vh] shadow-2xl relative z-10 flex flex-col main-900:rounded-none rounded-t-3xl border-t main-900:border-t-0 main-900:border-r border-border overflow-hidden outline-none main-900:mr-auto main-720:max-w-md main-720:rounded-3xl main-720:mb-10 main-900:max-w-none main-900:mb-0 main-900:ml-0"
        dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      >
        <div id={printAreaId} className="flex-1 overflow-y-auto p-4 main-900:p-6">
          <TaxInvoiceDocument order={view.invoice} tenant={view.tenant} onClose={onClose} untaxed={view.untaxed} />
        </div>
      </motion.div>
    </div>
  );
}
