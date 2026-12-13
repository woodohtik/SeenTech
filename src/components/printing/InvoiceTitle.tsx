import type { DocumentKind } from '../../shared/documentKind';

/**
 * The thermal invoice's title and VAT number (moved from SimplifiedTaxInvoice.tsx).
 * The kinds are src/shared/documentKind.ts's: provisional, receipt (no tax
 * title, no VAT number line), tax (the shop's number), and tax_no_trn -- the
 * same title, «الرقم الضريبي:» with an empty space after it, no zeros, no dash
 * (seen-simplified-invoice-no-trn-task.md).
 */
export type InvoiceKind = DocumentKind;

export function InvoiceTitle({ kind, vatNumber }: { kind: InvoiceKind; vatNumber: string }) {
  return (
    <>
      {/* Separator line between Seller info and Tax Invoice Title */}
      <div className="text-center my-1 pt-1 border-t border-solid border-slate-300">
        {kind === 'provisional' ? (
          <>
            <h1 className="text-[11.5px] font-black text-slate-900">إيصال مؤقت — ليس فاتورة ضريبية</h1>
            <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-600 font-sans mt-0.5">Provisional receipt — not a tax invoice</p>
            <p className="text-[8px] font-bold text-slate-700 mt-0.5">تصدر الفاتورة الضريبية بعد عودة الاتصال</p>
          </>
        ) : kind === 'receipt' ? (
          <>
            <h1 className="text-[11.5px] font-black text-slate-900">إيصال</h1>
            <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-600 font-sans mt-0.5">Receipt</p>
          </>
        ) : (
          <>
            <h1 className="text-[11.5px] font-black text-slate-900">فاتورة ضريبية مبسطة</h1>
            <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-600 font-sans mt-0.5">Simplified Tax Invoice</p>
          </>
        )}
      </div>

      {/* Tax Registration Number */}
      {kind !== 'receipt' && (
        <div className="text-center mb-1 text-[9px] font-bold text-slate-900 whitespace-nowrap">
          <span>الرقم الضريبي: </span>
          {kind === 'tax_no_trn'
            ? <span data-testid="vat-number-blank" className="inline-block min-w-[30mm]" />
            : <span className="font-mono font-black text-[9.5px]">{vatNumber}</span>}
        </div>
      )}
    </>
  );
}
