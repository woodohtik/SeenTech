/**
 * The thermal invoice's title and VAT number (moved from SimplifiedTaxInvoice.tsx).
 * Three kinds (seen-live-audit-round4-2026-12-03-task.md, M1):
 * - provisional: offline, no reserved invoice number, not a tax invoice (P3.2);
 * - receipt: a shop not registered for VAT -- no tax title, no VAT number;
 * - tax: a simplified tax invoice with the shop's VAT number.
 */
export type InvoiceKind = 'provisional' | 'receipt' | 'tax';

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
          <span className="font-mono font-black text-[9.5px]">{vatNumber}</span>
        </div>
      )}
    </>
  );
}
