import { Printer, Download, Share2, Receipt } from 'lucide-react';
import type { TFunction } from 'i18next';
import { downloadInvoicePDF } from '../../utils/pdfGenerator';
import { printReceiptArea } from '../printing/ReceiptPrintArea';
import type { InvoiceData } from '../printing/InvoiceReceipt';

/**
 * The «تم إصدار الفاتورة» screen's buttons (moved from PosPaymentSheet.tsx as is,
 * seen-simplified-invoice-no-trn-task.md phase 4 adds «طباعة إيصال»).
 */
export function PosIssuedActions({ t, invoiceData, invoiceNumber, toastError, handleShareWhatsApp }: {
  t: TFunction;
  invoiceData: InvoiceData | null | undefined;
  invoiceNumber: string;
  toastError: (messageOrError: unknown, description?: string | undefined) => void;
  handleShareWhatsApp: () => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 w-full pt-4 print:hidden">
      <button 
        onClick={async () => {
          try {
            const { printElementDetailed, getConfiguredPaperSize } = await import(
              '../../utils/printManager'
            );
            const res = await printElementDetailed('pos-invoice-print-area', {
              paperSize:
                invoiceData?.invoiceType === 'standard_b2b'
                  ? 'A4'
                  : getConfiguredPaperSize('80mm'),
              title: t('pos.receipt_print_title'),
            });
            if (!res.ok) toastError(res);
          } catch (e) {
            console.error('[POS] خطأ الطباعة:', e);
            window.print();
          }
        }}
        className="flex flex-col items-center justify-center p-4 rounded-2xl border border-border hover:border-brand hover:bg-brand/5 transition-all text-content group cursor-pointer"
      >
        <Printer size={24} className="mb-2 group-hover:scale-110 transition-transform" />
        <span className="text-sm font-bold">{t('pos.receipt_print')}</span>
      </button>
      <button
        type="button" data-print-receipt
        onClick={async () => { const res = await printReceiptArea('pos-receipt-print-area', t('pos.receipt_print_title')); if (!res.ok) toastError(res as any); }}
        className="flex flex-col items-center justify-center p-4 rounded-2xl border border-border hover:border-brand hover:bg-brand/5 transition-all text-content group cursor-pointer"
      >
        <Receipt size={24} className="mb-2 group-hover:scale-110 transition-transform" />
        <span className="text-sm font-bold">{t('tax_invoices.print_receipt', 'طباعة إيصال')}</span>
      </button>
      <button 
        onClick={async () => {
          try {
            await downloadInvoicePDF('pos-invoice-print-area', `Invoice-${invoiceNumber}.pdf`);
          } catch (e) {
            console.error(e);
            toastError(t('pos.invoice_download_failed'));
          }
        }}
        className="flex flex-col items-center justify-center p-4 rounded-2xl border border-border hover:border-brand hover:bg-brand/5 transition-all text-content group"
      >
        <Download size={24} className="mb-2 group-hover:scale-110 transition-transform" />
        <span className="text-sm font-bold">{t('pos.download_pdf')}</span>
      </button>
      <button
         className="flex flex-col items-center justify-center p-4 rounded-2xl border border-success/20 hover:border-success hover:bg-success/5 transition-all text-success group"
         onClick={handleShareWhatsApp}
      >
        <Share2 size={24} className="mb-2 group-hover:scale-110 transition-transform" />
        <span className="text-sm font-bold">{t('pos.share_whatsapp')}</span>
      </button>
    </div>
  );
}
