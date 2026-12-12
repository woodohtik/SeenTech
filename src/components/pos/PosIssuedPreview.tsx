import { StandardInvoice, ThermalInvoice, type InvoiceData } from '../printing/InvoiceReceipt';

/**
 * The invoice just issued, as shown in the POS window after the sale.
 *
 * seen-b2b-tax-invoice-official-task.md, staging trial 12 December (INV-165): a business sale showed the
 * till receipt here («فاتورة ضريبية مبسطة», «شكراً لزيارتكم») while its PDF and print were the A4
 * invoice. A business invoice is previewed as that A4 page, shrunk to the window's width (210mm ≈ 794px
 * at 0.45 is about 357px, inside the window on a phone and on a computer).
 */
export function PosIssuedPreview({ data }: { data: InvoiceData }) {
  const a4 = data.invoiceType === 'standard_b2b';
  return (
    <div data-issued-preview={a4 ? 'A4' : '80mm'}
      className="w-full max-h-[50vh] overflow-y-auto bg-surface-muted rounded-xl border border-border p-4 flex justify-center custom-scrollbar">
      {a4 ? (
        <div className="w-[210mm] shrink-0 bg-surface shadow-sm" style={{ zoom: 0.45 }} dir="rtl">
          <StandardInvoice data={data} size="A4" />
        </div>
      ) : (
        <ThermalInvoice data={data} size="80mm" />
      )}
    </div>
  );
}
