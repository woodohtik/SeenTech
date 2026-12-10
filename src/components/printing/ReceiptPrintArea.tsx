import React from 'react';
import { Receipt } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * «طباعة إيصال» (seen-simplified-invoice-no-trn-task.md, phase 4): the same sale
 * printed as a receipt -- the lines and the total only, no tax title, no VAT
 * number, no QR (Q6). Print only: the PDF, WhatsApp and the public link stay
 * the simplified tax invoice (Q5).
 *
 * The receipt is drawn off screen in its own area; the print engine copies
 * the area and drops the classes that hide it (printManager's HIDING_CLASS_RE).
 */
export function ReceiptPrintArea({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div className="hidden" aria-hidden="true" data-receipt-area>
      <div id={id}>{children}</div>
    </div>
  );
}

/** Prints a receipt area on the shop's thermal paper size. */
export async function printReceiptArea(id: string, title: string): Promise<{ ok: boolean; message?: string }> {
  const { printElementDetailed, getConfiguredPaperSize } = await import('../../utils/printManager');
  return printElementDetailed(id, { paperSize: getConfiguredPaperSize('80mm'), title });
}

/** The button next to «طباعة», in the style of «إرفاق PDF». */
export function PrintReceiptButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      data-print-receipt
      className={`flex-1 min-w-[110px] px-3 py-2.5 bg-surface border border-border text-content-muted hover:text-content rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer text-sm ${className}`}
    >
      <Receipt size={16} aria-hidden="true" /> {t('tax_invoices.print_receipt', 'طباعة إيصال')}
    </button>
  );
}
