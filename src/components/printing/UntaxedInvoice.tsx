import React from 'react';
import Barcode from 'react-barcode';
import { ShoppingBag } from 'lucide-react';
import { CurrencySymbol } from '../CurrencySymbol';
import { sellerForInvoice } from '../../utils/sellerDetails';
import { computePaidRemaining } from '../../utils/cartTotals';
import { DEFAULT_THANK_YOU, useInvoiceLayout } from '../../lib/invoiceLayout';
import { invoiceOfferRows, type InvoiceOffer } from '../../lib/offers/invoiceOffers';
import { InvoiceOrderNote } from './InvoiceOrderNote';

/**
 * «فاتورة / Invoice» for a shop not registered for VAT (seen-order-sheet-untaxed-invoice-task.md, phase 4, ق1):
 * the 80mm invoice's structure (SimplifiedTaxInvoice: the shop, the lines, the total, paid and left, how it
 * was paid) with nothing about tax -- no VAT number, no tax line, no QR, no «ضريبية». Its number is the
 * order's number. Printed in Arabic, as the tax invoice is, inside the same #simplified-invoice-container.
 */
export interface UntaxedInvoiceItem {
  name: string;
  quantity: number;
  unitPrice: number;
  /** The line's specs in the shop's own fields, on one line. */
  specs?: string;
  quantityUnit?: string;
}

export interface UntaxedInvoiceProps {
  orderNumber: string;
  issueDate: string;
  paymentMethod: string;
  paymentMethodEn?: string;
  seller: { name: string; nameEn?: string; logoUrl?: string; address: string; phone?: string; crNumber?: string; vatNumber?: string };
  customerName?: string;
  items: UntaxedInvoiceItem[];
  offers?: InvoiceOffer[];
  totals: { discount: number; grandTotal: number; paidAmount?: number; remainingAmount?: number };
  branchName?: string;
  sellerName?: string;
  /** «طباعة إيصال» (seen-simplified-invoice-no-trn-task.md): titled «إيصال / Receipt». */
  kind?: 'invoice' | 'receipt';
  /** The order's note for the customer (seen-order-invoice-note-task.md). */
  note?: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function Money({ amount, negative }: { amount: number; negative?: boolean }) {
  return (
    <span className="font-mono font-bold shrink-0 inline-flex items-center gap-0.5 whitespace-nowrap">
      {negative ? '-' : ''}{amount.toFixed(2)} <CurrencySymbol className="h-[1em] w-auto shrink-0" />
    </span>
  );
}

function Row({ label, en, children }: { label: string; en: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center py-0.5">
      <div className="text-right font-bold text-slate-900 min-w-0 break-words">
        <span className="text-slate-600 font-bold">{label}: </span>{children}
      </div>
      <span className="text-slate-500 font-sans text-[7.5px] font-bold shrink-0 ps-1 whitespace-nowrap">{en}</span>
    </div>
  );
}

export default function UntaxedInvoice({ orderNumber, issueDate, paymentMethod, paymentMethodEn = 'Cash', seller: rawSeller, customerName, items, offers, totals, branchName, sellerName, kind = 'invoice', note }: UntaxedInvoiceProps) {
  const layout = useInvoiceLayout();
  const seller = { ...rawSeller, ...sellerForInvoice(rawSeller, layout.header), logoUrl: layout.header.logoUrl || rawSeller.logoUrl };
  const align = layout.header.alignment;
  const alignText = align === 'right' ? 'text-right' : align === 'left' ? 'text-left' : 'text-center';
  const alignBox = align === 'right' ? 'ml-auto mr-0' : align === 'left' ? 'mr-auto ml-0' : 'mx-auto';
  const invoiceDate = new Date(issueDate || new Date().toISOString());

  const grandTotal = Number(totals.grandTotal) || 0;
  const linesTotal = round2(items.reduce((s, item) => s + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0), 0));
  const offerRows = invoiceOfferRows(offers, (offers ?? []).reduce((s, o) => s + (Number(o.amount) || 0), 0));
  const offersTotal = round2(offerRows.reduce((s, o) => s + o.net, 0));
  // Whatever takes the lines down to the total and is not an offer: the discount, so the figures add up.
  const discount = round2(Math.max(0, linesTotal - offersTotal - grandTotal));
  const { paidAmount, remainingAmount } = computePaidRemaining(grandTotal, totals.paidAmount, totals.remainingAmount);
  const totalPieces = items.reduce((sum, item) => sum + (item.quantity || 1), 0);

  return (
    <div className="w-full max-w-[80mm] mx-auto bg-white font-sans text-right print:px-3 print:py-1.5" dir="rtl" data-untaxed-invoice>
      <div id="simplified-invoice-container" className="bg-white px-2 py-1 print:px-2.5 print:py-1 text-slate-900 text-[9px] leading-tight">
        <div className={`mb-1 ${alignText}`}>
          {seller.logoUrl ? (
            <img src={seller.logoUrl} alt="Seller Logo" referrerPolicy="no-referrer" crossOrigin="anonymous"
              className={`w-24 h-24 object-contain rounded-xl p-1 mb-1 ${alignBox} ${layout.header.logoBorder ? 'border border-slate-200' : ''}`} />
          ) : (
            <div className={`w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-1 ${alignBox}`}><ShoppingBag size={20} /></div>
          )}
          <h2 className="text-[11.5px] font-black text-slate-900 leading-tight">{seller.name}</h2>
          {seller.nameEn && <h3 className="text-[8.5px] font-bold text-slate-600 font-sans tracking-wide mt-0.5">{seller.nameEn}</h3>}
        </div>

        <div className="space-y-0.5 mb-1 border-t border-solid border-slate-300 pt-1 text-[9px]">
          {seller.address && <Row label="العنوان" en="Address"><span>{seller.address}</span></Row>}
          {seller.phone && <Row label="رقم الهاتف" en="Phone No."><span className="font-mono text-[9.5px]" dir="ltr">{seller.phone}</span></Row>}
          {rawSeller.crNumber && <Row label="السجل التجاري" en="CR No."><span className="font-mono text-[9.5px]" dir="ltr">{rawSeller.crNumber}</span></Row>}
        </div>

        <div className="text-center my-1 pt-1 border-t border-solid border-slate-300">
          <h1 className="text-[11.5px] font-black text-slate-900">{kind === 'receipt' ? 'إيصال' : 'فاتورة'}</h1>
          <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-600 font-sans mt-0.5">{kind === 'receipt' ? 'Receipt' : 'Invoice'}</p>
          {kind === 'invoice' && <p className="text-[8px] font-bold text-slate-700 mt-0.5">المنشأة غير مسجلة في ضريبة القيمة المضافة</p>}
        </div>

        <div className="space-y-0.5 mb-1 border-t border-solid border-slate-300 pt-1 text-[9px]">
          <Row label="رقم الطلب" en="Order No."><bdi dir="ltr" className="font-mono font-black text-[9.5px] uppercase">#{orderNumber}</bdi></Row>
          <Row label="التاريخ" en="Date">
            <span className="font-mono text-slate-900 text-[9.5px]" dir="ltr">{invoiceDate.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
            <span className="font-mono text-slate-700 text-[8.5px] ms-3" dir="ltr">{invoiceDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
          </Row>
          {branchName && <Row label="الفرع" en="Branch"><span>{branchName}</span></Row>}
          {sellerName && <Row label="البائع" en="Seller"><span>{sellerName}</span></Row>}
          {layout.columns.showCustomerName && customerName && <Row label="العميل" en="Customer"><span>{customerName}</span></Row>}
        </div>

        <div className="mb-1 border-y border-solid border-slate-300 py-1 space-y-0.5">
          <div className="flex justify-between items-end text-[8px] font-black text-slate-700 tracking-tight border-b border-solid border-slate-300 pb-0.5 gap-1">
            <span className="flex-1 min-w-0 text-right">المنتج / Item</span>
            {layout.columns.showUnitPrice && <span className="w-12 shrink-0 text-center">السعر</span>}
            <span className="w-14 shrink-0 text-left font-bold">الإجمالي</span>
          </div>
          {items.map((item, idx) => (
            <div key={idx} className="py-0.5 border-b border-solid border-slate-100 last:border-0">
              <div className="flex justify-between items-start text-[9px] text-slate-900 gap-1">
                <div className="flex-1 min-w-0 text-right font-bold leading-tight break-words">
                  <span className="font-mono text-slate-800 font-bold" dir="ltr">× {item.quantity}</span>
                  {item.quantityUnit ? <span className="font-bold text-slate-800"> {item.quantityUnit}</span> : null}{' '}{item.name}
                </div>
                {layout.columns.showUnitPrice && <span className="w-12 shrink-0 text-center"><Money amount={Number(item.unitPrice) || 0} /></span>}
                <span className="w-14 shrink-0 text-left font-black"><Money amount={round2((Number(item.unitPrice) || 0) * (Number(item.quantity) || 0))} /></span>
              </div>
              {layout.columns.showItemSpecs && item.specs && <div className="text-[7.5px] text-slate-600 font-bold leading-tight break-words">{item.specs}</div>}
            </div>
          ))}
        </div>

        <div className="space-y-0.5 border-b border-solid border-slate-300 pb-1 mb-1 text-[9px]">
          {offerRows.map((o, i) => (
            <div key={i} className="flex justify-between items-start gap-2 text-red-600 font-black">
              <span className="min-w-0 break-words">عرض: {o.name}{o.licenseNo ? ` (ترخيص ${o.licenseNo})` : ''} / Offer:</span>
              <Money amount={o.net} negative />
            </div>
          ))}
          {discount > 0.005 && (
            <div className="flex justify-between items-center gap-2 text-red-600 font-black">
              <span className="whitespace-nowrap">الخصم / Discount:</span>
              <Money amount={discount} negative />
            </div>
          )}
          <div className="flex justify-between items-center gap-2 text-[10.5px] font-black text-slate-900 pt-0.5">
            <span className="whitespace-nowrap">الإجمالي / Total:</span>
            <span className="text-[11px]"><Money amount={grandTotal} /></span>
          </div>
        </div>

        <div className="space-y-0.5 border-b border-solid border-slate-300 pb-1 mb-1 text-[9px] text-slate-800 font-bold">
          <div className="flex justify-between items-center gap-2"><span className="whitespace-nowrap">المدفوع / Paid Amount:</span><Money amount={paidAmount} /></div>
          <div className="flex justify-between items-center gap-2"><span className="whitespace-nowrap">المتبقي / Remaining:</span><Money amount={remainingAmount} /></div>
          <div className="flex justify-between items-center gap-2"><span className="whitespace-nowrap">عدد القطع / Total Pieces:</span><span className="font-mono shrink-0">{totalPieces}</span></div>
          <div className="flex justify-between items-center gap-2"><span className="whitespace-nowrap">طريقة الدفع / Payment:</span><span className="text-left min-w-0"><bdi dir="rtl" data-pay-ar="" className="whitespace-nowrap">{paymentMethod}</bdi> / <bdi dir="ltr" data-pay-en="" className="whitespace-nowrap">{paymentMethodEn}</bdi></span></div>
        </div>
        <InvoiceOrderNote note={note} variant="roll" />

        {layout.columns.showBarcode && orderNumber && (
          <div className="flex justify-center mb-1"><Barcode value={String(orderNumber)} format="CODE128" width={1} height={28} fontSize={9} margin={0} displayValue /></div>
        )}
        {layout.footer.returnPolicy && (
          <p className="mb-1 text-[8px] font-bold text-slate-700 leading-snug whitespace-pre-line break-words text-center">{layout.footer.returnPolicy}</p>
        )}
        <div className="pt-0.5 text-center">
          <p className="font-black text-slate-900 text-[9.5px] mb-0.5 break-words">{layout.footer.thankYouMessage || DEFAULT_THANK_YOU}</p>
          <p className="text-[7.5px] text-slate-600 font-bold font-sans uppercase tracking-wider">Thank you for your visit</p>
        </div>
      </div>
    </div>
  );
}
