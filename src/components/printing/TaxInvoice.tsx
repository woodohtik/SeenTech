import React from 'react';
import { sellerForInvoice } from '../../utils/sellerDetails';
import { useTranslation } from 'react-i18next';
import { dayMonthYear } from '../../lib/dateText';
import { QRCodeSVG } from 'qrcode.react';
import Barcode from 'react-barcode';
import { inferLineTaxType } from '../../utils/lineTaxType';
import { DEFAULT_THANK_YOU, allocateInvoiceLines, totalsFromLines, useInvoiceLayout, type InvoiceLayoutState } from '../../lib/invoiceLayout';
import { invoiceOfferRows, type InvoiceOffer } from '../../lib/offers/invoiceOffers';
import { generateZatcaQR } from '../../services/zatcaService';
import { calculateItemTax } from '../../utils/b2bHelper';
import { computePaidRemaining } from '../../utils/cartTotals';
import { FileText, Printer, Mail, Phone, MapPin, Layers, Globe } from 'lucide-react';
import { CurrencySymbol } from '../CurrencySymbol';
import type { ProductTaxType } from '../../types';

export interface InvoiceItem {
  id?: string;
  name: string;
  quantity: number;
  unitPrice: number; // Price as configured on the product -- its tax treatment is taxType, not assumed.
  /** Defaults to 'inclusive' when absent, matching this component's historical assumption. */
  taxType?: ProductTaxType;
  vatAmount?: number;
  total?: number;
  measurements?: { label: string; value: string | number }[];
  /** The line's specs in the shop's own fields, on one line (seen-verticals-readiness-task.md Phase 3). */
  specs?: string;
  /** This line's offer share, in its price's terms (seen-promotional-offers-task.md). */
  offerDiscount?: number;
}

export interface SellerInfo {
  name: string;
  nameEn?: string;
  logoUrl?: string;
  vatNumber: string;
  address: string;
  addressEn?: string;
  crNumber?: string;
  phone?: string;
  email?: string;
}

export interface BuyerInfo {
  name: string;
  nameEn?: string;
  vatNumber?: string;
  address?: string;
  addressEn?: string;
  phone?: string;
  email?: string;
  crNumber?: string;
}

export interface TaxInvoiceProps {
  invoiceNumber: string;
  issueDate: string;
  supplyDate: string;
  paymentMethod: string;
  paymentMethodEn?: string;
  seller: SellerInfo;
  buyer: BuyerInfo;
  items: InvoiceItem[];
  totals?: {
    subtotal: number; // Excluding VAT
    discount: number;
    taxableAmount: number;
    vatAmount: number; // 15% VAT
    grandTotal: number;
    paidAmount?: number;
    remainingAmount?: number;
  };
  qrCodeBase64?: string;
  /** The order's offers (applied_offers), printed in the totals (seen-promotional-offers-task.md). */
  offers?: InvoiceOffer[];
  orderId?: string;
  onPrint?: () => void;
  hidePrintButton?: boolean;
  showCustomerName?: boolean;
  logoBorder?: boolean;
  showMeasurements?: boolean;
  /** Print each line's specs under its name (default: yes). */
  showItemSpecs?: boolean;
  /** Fraction (e.g. 0.15 for 15%), not a percentage. Defaults to 0.15 (KSA standard rate). */
  vatRate?: number;
  /** The layout to print with (the settings preview passes its unsaved edits); left out: the shop's. */
  layout?: InvoiceLayoutState;
}

export default function TaxInvoice({
  invoiceNumber,
  issueDate,
  supplyDate,
  paymentMethod,
  paymentMethodEn = 'Cash',
  seller: rawSeller,
  buyer,
  items,
  totals,
  qrCodeBase64,
  offers,
  orderId,
  onPrint,
  hidePrintButton = false,
  showCustomerName: showCustomerNameProp,
  logoBorder: logoBorderProp,
  showMeasurements: showMeasurementsProp,
  showItemSpecs: showItemSpecsProp,
  vatRate: vatRateProp,
  layout: layoutProp,
}: TaxInvoiceProps) {
  const { t } = useTranslation();
  // seen-invoice-layout-settings-task.md: the shop's layout, from the shop's
  // row (lib/invoiceLayout.ts) -- the same on every device and on a reprint.
  const shopLayout = useInvoiceLayout();
  const layout = layoutProp ?? shopLayout;
  const showCustomerName = showCustomerNameProp ?? layout.columns.showCustomerName;
  const logoBorder = logoBorderProp ?? layout.header.logoBorder;
  const showMeasurements = showMeasurementsProp ?? layout.columns.showMeasurements;
  const showItemSpecs = showItemSpecsProp ?? layout.columns.showItemSpecs;
  const vatRate = vatRateProp ?? layout.shopVatRate;
  const align = layout.header.alignment;
  // P6 (MONEY-21), as on the thermal receipt: a line without a tax type of its
  // own is read the way that makes the lines add up to the invoice's total --
  // not assumed to include VAT (a 350 line before VAT printed as 304.35).
  const fallbackTaxType = inferLineTaxType(items, totals, vatRate);
  const showUnitPrice = layout.columns.showUnitPrice;
  // P6 (ZATCA-16): the shop's official details win; the layout only fills an
  // empty one, and chooses the contact numbers and the logo.
  const seller = { ...rawSeller, ...sellerForInvoice(rawSeller, layout.header), logoUrl: layout.header.logoUrl || rawSeller.logoUrl };
  const computedTotals = totals || totalsFromLines(items, fallbackTaxType, vatRate);

  // Task file phase 3: each line's share of the discount, VAT at the shop's
  // rate, the lines adding up to the invoice (as in the ZATCA XML).
  const allocated = allocateInvoiceLines(
    items.map((item) => ({ unitPrice: item.unitPrice, quantity: item.quantity, taxType: item.taxType || fallbackTaxType, offerDiscount: item.offerDiscount })),
    { subtotal: computedTotals.subtotal, discount: computedTotals.discount, vatAmount: computedTotals.vatAmount },
    vatRate,
  );
  const offerRows = invoiceOfferRows(offers, allocated.reduce((s, l) => s + l.offerShare, 0));

  // Was entirely absent from this component -- a partially-paid B2B order
  // printed through TaxInvoice (unlike SimplifiedTaxInvoice, which already
  // had this) showed no sign a balance was still owed.
  const { paidAmount, remainingAmount } = computePaidRemaining(computedTotals.grandTotal, totals?.paidAmount, totals?.remainingAmount);

  const invoiceDate = new Date(issueDate || new Date().toISOString());
  const finalQr = qrCodeBase64 || generateZatcaQR(
    seller.name,
    seller.vatNumber,
    invoiceDate.toISOString(),
    computedTotals.grandTotal.toFixed(2),
    computedTotals.vatAmount.toFixed(2)
  );

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
    } else {
      window.print();
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto bg-white p-1 font-sans text-right print:p-2 print:px-4" dir="rtl">
      
      {/* Print Trigger Button (Hidden in Print Mode) */}
      {!hidePrintButton && (
        <div className="flex justify-start mb-6 print:hidden">
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand text-white rounded-xl font-bold text-sm shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
          >
            <Printer size={16} />
            <span>{t('printing.print_invoice')}</span>
          </button>
        </div>
      )}

      {/* Invoice Frame */}
      <div id="standard-tax-invoice-container" className="bg-white border border-slate-200 rounded-2xl p-8 print:border-none print:px-5 print:py-4">
        
        {/* Bilingual Title Ribbon */}
        <div className={`border-b-2 border-slate-800 pb-6 mb-8 flex flex-col justify-between items-center gap-6 ${align === 'center' ? '' : align === 'left' ? 'md:flex-row-reverse' : 'md:flex-row'}`}>
          {/* Logo & Seller Title, placed by the layout's alignment */}
          <div className={`flex items-center gap-4 ${align === 'center' ? 'flex-col text-center' : align === 'left' ? 'flex-row-reverse text-left' : 'text-right'}`}>
            {seller.logoUrl ? (
              <img
                src={seller.logoUrl}
                alt="Seller Logo"
                className={`w-20 h-20 object-contain rounded-xl p-1 ${logoBorder ? 'border border-slate-100' : ''}`}
                referrerPolicy="no-referrer"
                crossOrigin="anonymous"
              />
            ) : (
              <div className="w-20 h-20 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
                <FileText size={32} />
              </div>
            )}
            <div>
              <h2 className="text-xl font-black text-slate-900">{seller.name}</h2>
              {seller.nameEn && <h3 className="text-sm font-semibold text-slate-500 font-sans tracking-wide">{seller.nameEn}</h3>}
              <div className="text-xs text-slate-500 mt-1 flex flex-col gap-0.5">
                <p>الرقم الضريبي للبائع: <span className="font-mono font-bold text-slate-700">{seller.vatNumber}</span></p>
                <p className="text-[10px] text-slate-500">Seller VAT Registration Number</p>
                {seller.crNumber && (
                  <p>رقم السجل التجاري: <span className="font-mono text-slate-600">{seller.crNumber}</span></p>
                )}
              </div>
            </div>
          </div>

          {/* Compliant ZATCA Main Badge */}
          <div className="text-center md:text-left flex flex-col items-center md:items-end">
            <div className="bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-sm text-center">
              <h1 className="text-lg font-black tracking-wide leading-tight">فاتورة ضريبية</h1>
              <p className="text-[10px] font-bold tracking-[0.16em] uppercase text-slate-300">Tax Invoice</p>
            </div>
            <div className="mt-3 flex gap-2 text-xs text-slate-500 justify-end flex-wrap max-w-xs">
              {seller.address && (
                <span className="flex items-center gap-1"><MapPin size={12} /> {seller.address}</span>
              )}
              {seller.phone && (
                <span className="flex items-center gap-1"><Phone size={12} /> <bdi dir="ltr">{seller.phone}</bdi></span>
              )}
            </div>
          </div>
        </div>

        {/* Invoice Primary Metadata Block */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 bg-slate-50/70 border border-slate-200/60 rounded-2xl p-6">
          <div className="space-y-3.5">
            <div className="flex justify-between border-b border-dashed border-slate-200 pb-2">
              <div className="text-right">
                <span className="text-xs font-black text-slate-800">رقم الفاتورة</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans font-bold">Invoice Number</span>
              </div>
              <bdi dir="ltr" className="font-mono font-black text-slate-900 text-lg uppercase">#{invoiceNumber}</bdi>
            </div>

            <div className="flex justify-between border-b border-dashed border-slate-200 pb-2">
              <div className="text-right">
                <span className="text-xs font-black text-slate-800">تاريخ الإصدار</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans font-bold">Date of Issue</span>
              </div>
              <div className="text-left font-bold text-slate-800 text-sm flex items-center gap-2">
                <span className="font-mono text-slate-900" dir="ltr">
                  {invoiceDate.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                </span>
                <span className="text-xs font-mono text-slate-500" dir="ltr">
                  {invoiceDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                </span>
              </div>
            </div>

            <div className="flex justify-between pb-1">
              <div className="text-right">
                <span className="text-xs font-black text-slate-800">تاريخ التوريد</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans font-bold">Date of Supply</span>
              </div>
              <span className="font-bold text-slate-800 text-sm" dir="ltr">{dayMonthYear(new Date(supplyDate || issueDate))}</span>
            </div>
          </div>

          <div className="space-y-3.5">
            <div className="flex justify-between border-b border-dashed border-slate-200 pb-2">
              <div className="text-right">
                <span className="text-xs font-black text-slate-800">طريقة الدفع</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans font-bold">Payment Method</span>
              </div>
              <span className="font-extrabold text-slate-800 text-sm">{paymentMethod} / {paymentMethodEn}</span>
            </div>

            <div className="flex justify-between pb-1">
              <div className="text-right">
                <span className="text-xs font-black text-slate-800">حالة الفاتورة</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans font-bold">Invoice Status</span>
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">خاضعة للضريبة / Taxable</span>
            </div>
          </div>
        </div>

        {/* Client details section (Critical for standard B2B) */}
        {showCustomerName && (
          <div className="mb-8 border border-slate-200 rounded-2xl overflow-hidden">
            <div className="bg-slate-900 px-5 py-3 text-white flex justify-between items-center">
              <span className="text-sm font-black">بيانات العميل (المشتري)</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-300">Buyer (Customer) Details</span>
            </div>
            <div className="p-6 bg-white grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-3">
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500 font-medium">اسم العميل / Customer Name:</span>
                  <span className="font-black text-slate-800">{buyer.name} {buyer.nameEn ? `/ ${buyer.nameEn}` : ''}</span>
                </div>
                {buyer.vatNumber ? (
                  <div className="flex justify-between border-b border-slate-100 pb-1.5">
                    <span className="text-slate-500 font-medium">الرقم الضريبي / Tax ID (VAT):</span>
                    <span className="font-mono font-bold text-slate-800">{buyer.vatNumber}</span>
                  </div>
                ) : (
                  <div className="flex justify-between border-b border-slate-100 pb-1.5">
                    <span className="text-slate-500 font-medium font-sans">الرقم الضريبي للعميل / Customer VAT:</span>
                    <span className="text-slate-500 font-medium font-sans italic">غير متوفر / Not Provided</span>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {buyer.address && (
                  <div className="flex justify-between border-b border-slate-100 pb-1.5">
                    <span className="text-slate-500 font-medium">العنوان / Address:</span>
                    <span className="font-bold text-slate-700">{buyer.address} {buyer.addressEn ? `/ ${buyer.addressEn}` : ''}</span>
                  </div>
                )}
                {buyer.phone && (
                  <div className="flex justify-between border-b border-slate-100 pb-1.5">
                    <span className="text-slate-500 font-medium font-sans">الهاتف / Phone:</span>
                    <span className="font-mono font-bold text-slate-700" dir="ltr">{buyer.phone}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Detailed Items Table */}
        <div className="mb-8 border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-900 text-white text-[10px] font-black">
                <th className="p-2.5 leading-tight text-right w-8">#</th>
                <th className="p-2.5 leading-tight text-right">الصنف والوصف<br/><span className="text-[8px] text-slate-300 uppercase font-sans font-normal">Line Item Description</span></th>
                <th className="p-2.5 leading-tight text-center w-12">الكمية<br/><span className="text-[8px] text-slate-300 uppercase font-sans font-normal">Qty</span></th>
                {showUnitPrice && (<th className="p-2.5 leading-tight text-right w-20">سعر الوحدة خاضع<br/><span className="text-[8px] text-slate-300 uppercase font-sans font-normal">Unit Price (Exc)</span></th>)}
                <th className="p-2.5 leading-tight text-right w-20">المبلغ الخاضع<br/><span className="text-[8px] text-slate-300 uppercase font-sans font-normal">Taxable Amt</span></th>
                <th className="p-2.5 leading-tight text-center w-14">الضريبة<br/><span className="text-[8px] text-slate-300 uppercase font-sans font-normal">VAT Rate</span></th>
                <th className="p-2.5 leading-tight text-right w-20">مبلغ الضريبة<br/><span className="text-[8px] text-slate-300 uppercase font-sans font-normal">VAT Amount</span></th>
                <th className="p-2.5 leading-tight text-right w-24 bg-slate-800">المجموع شامل الضريبة<br/><span className="text-[8px] text-slate-200 uppercase font-sans font-normal">Subtotal (Inc VAT)</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {items.map((item, index) => {
                const itemTaxType = item.taxType || fallbackTaxType;
                const line = allocated[index];
                const itemTotalExc = line.taxable;
                const itemVat = line.vat;
                const itemTotalInc = line.total;
                const itemUnitExc = calculateItemTax(item.unitPrice, itemTaxType, vatRate, 1).basePrice;

                return (
                  <React.Fragment key={index}>
                    <tr className="hover:bg-slate-50 transition-colors text-slate-700">
                      <td className="p-2.5 font-mono text-[10px] text-slate-500 text-center">{index + 1}</td>
                      <td className="p-2.5">
                        {/*
                          No "N ×" prefix on this template, unlike the thermal
                          receipt: a full B2B tax invoice must carry quantity as
                          its own ZATCA field, and that column is right here, so
                          prefixing the name would print the quantity twice.
                        */}
                        <p className="font-extrabold text-slate-900 leading-snug">{item.name}</p>
                        {showItemSpecs && item.specs && (
                          <p className="text-[10px] text-slate-500 font-bold leading-snug mt-0.5">{item.specs}</p>
                        )}
                      </td>
                      <td className="p-2.5 text-center font-bold font-mono text-slate-800">{item.quantity}</td>
                      {showUnitPrice && <td className="p-2.5 font-mono text-slate-600">{itemUnitExc.toFixed(2)}</td>}
                      <td className="p-2.5 font-mono text-slate-600">{itemTotalExc.toFixed(2)}</td>
                      <td className="p-2.5 text-center font-bold text-slate-500 font-mono text-[10px]">{Math.round(line.vatRate * 100)}%</td>
                      <td className="p-2.5 font-mono text-slate-600">{itemVat.toFixed(2)}</td>
                      <td className="p-2.5 font-mono font-black text-slate-900 bg-slate-50/50">{itemTotalInc.toFixed(2)}</td>
                    </tr>
                    {showMeasurements && item.measurements && item.measurements.length > 0 && (
                      <tr className="bg-slate-50/40">
                        <td className="p-0" />
                        <td colSpan={7} className="px-2.5 pb-2.5">
                          <div className="grid grid-cols-4 gap-x-4 gap-y-1 border-t border-dashed border-slate-200 pt-2">
                            {item.measurements.map((m, mi) => (
                              <div key={mi} className="flex justify-between gap-1 text-[10px] text-slate-500 font-bold">
                                <span>{m.label}:</span>
                                <span className="font-mono text-slate-800">{m.value}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        </div>

        {/* Totals Breakdown Block + ZATCA QR Code */}
        <div className="flex flex-col md:flex-row justify-between items-start gap-8 mb-8">
          
          <div className="flex gap-4 w-full md:w-auto">
            {/* Compliant ZATCA QR Block (TLV Based) */}
            <div className="flex flex-col items-center p-3 bg-slate-50 border border-slate-200 rounded-2xl shadow-sm text-center">
              <div className="bg-white p-3 rounded-xl border border-slate-200">
                <QRCodeSVG value={finalQr} size={110} level="M" />
              </div>
            </div>
          </div>

          {/* Bilingual Totals Grid */}
          <div className="w-full md:w-96 border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm flex flex-col">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center text-xs font-bold text-slate-500 bg-slate-50/20">
              <div className="text-right leading-tight">
                <span className="font-black text-slate-700">الإجمالي غير شامل ضريبة القيمة المضافة</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans">Total (Excluding VAT)</span>
              </div>
              <span className="font-mono font-extrabold text-slate-800 text-sm flex items-center gap-1">
                {computedTotals.subtotal.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
              </span>
            </div>

            {/* seen-promotional-offers-task.md: each offer, by name and licence, before VAT. */}
            {offerRows.map((o, i) => (
              <div key={i} className="p-4 border-b border-slate-100 flex justify-between items-center gap-2 text-xs font-bold text-slate-500 bg-red-50/10">
                <div className="text-right leading-tight min-w-0">
                  <span className="font-black text-red-700 break-words">عرض: {o.name}</span>
                  <span className="block text-[9px] text-slate-500 font-sans">Offer{o.licenseNo ? ` · ترخيص ${o.licenseNo}` : ''}</span>
                </div>
                <span className="font-mono font-extrabold text-red-600 text-sm flex items-center gap-1">-{o.net.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" /></span>
              </div>
            ))}
            {computedTotals.discount > 0 && (
              <div className="p-4 border-b border-slate-100 flex justify-between items-center text-xs font-bold text-slate-500 bg-red-50/10">
                <div className="text-right leading-tight">
                  <span className="font-black text-red-700">الخصم المستقطع</span>
                  <span className="block text-[9px] text-slate-500 uppercase font-sans">Discount</span>
                </div>
                <span className="font-mono font-extrabold text-red-600 text-sm flex items-center gap-1">
                  -{computedTotals.discount.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
                </span>
              </div>
            )}

            <div className="p-4 border-b border-slate-100 flex justify-between items-center text-xs font-bold text-slate-500 bg-slate-50/20">
              <div className="text-right leading-tight">
                <span className="font-black text-slate-700">المبلغ الخاضع للضريبة</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans">Total Taxable Amount</span>
              </div>
              <span className="font-mono font-extrabold text-slate-800 text-sm flex items-center gap-1">
                {computedTotals.taxableAmount.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
              </span>
            </div>

            <div className="p-4 border-b border-slate-100 flex justify-between items-center text-xs font-bold text-slate-500 bg-slate-50/20">
              <div className="text-right leading-tight">
                <span className="font-black text-slate-700">إجمالي ضريبة القيمة المضافة (15%)</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans">Total VAT (15%)</span>
              </div>
              <span className="font-mono font-extrabold text-slate-800 text-sm flex items-center gap-1">
                {computedTotals.vatAmount.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
              </span>
            </div>

            <div className="p-5 bg-slate-900 flex justify-between items-center">
              <div className="text-right text-white leading-tight">
                <span className="font-black text-lg">المجموع المستحق (شامل الضريبة)</span>
                <span className="block text-[10px] text-slate-300 uppercase font-sans font-bold tracking-widest mt-0.5">Grand Total (Inc VAT)</span>
              </div>
              <span className="font-mono text-xl font-black text-white flex items-center gap-1">
                {computedTotals.grandTotal.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
              </span>
            </div>

            {/* Paid / Remaining -- a partially-paid order must show the
                outstanding balance on the printed invoice, not just the
                grand total. */}
            <div className="p-4 border-b border-slate-100 flex justify-between items-center text-xs font-bold text-slate-500 bg-slate-50/20">
              <div className="text-right leading-tight">
                <span className="font-black text-slate-700">المبلغ المدفوع</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans">Paid Amount</span>
              </div>
              <span className="font-mono font-extrabold text-slate-800 text-sm flex items-center gap-1">
                {paidAmount.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
              </span>
            </div>
            <div className="p-4 flex justify-between items-center text-xs font-bold">
              <div className="text-right leading-tight">
                <span className={`font-black ${remainingAmount > 0 ? 'text-red-700' : 'text-slate-700'}`}>المبلغ المتبقي</span>
                <span className="block text-[9px] text-slate-500 uppercase font-sans">Remaining Amount</span>
              </div>
              <span className={`font-mono font-extrabold text-sm flex items-center gap-1 ${remainingAmount > 0 ? 'text-red-600' : 'text-slate-800'}`}>
                {remainingAmount.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
              </span>
            </div>
          </div>

        </div>

        {/* Official Compliance Footer */}
        <div className="pt-6 border-t-2 border-slate-900 border-dashed text-center flex flex-col items-center">
          {layout.columns.showBarcode && invoiceNumber && (
            <div className="mb-3" data-testid="invoice-barcode">
              <Barcode value={String(invoiceNumber)} format="CODE128" width={1.2} height={36} fontSize={11} margin={0} displayValue />
            </div>
          )}
          {layout.footer.returnPolicy && (
            <p className="mb-3 max-w-xl text-xs font-bold text-slate-700 leading-relaxed whitespace-pre-line break-words" data-testid="invoice-return-policy">
              {layout.footer.returnPolicy}
            </p>
          )}
          <p className="text-sm font-black text-slate-900 mb-1 break-words">{layout.footer.thankYouMessage || DEFAULT_THANK_YOU}</p>
          <p className="text-xs font-bold text-slate-500 font-sans tracking-wide">Thank you for your business. We look forward to seeing you again.</p>
        </div>

      </div>

      {/* Styled Printable Setup */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page { margin: 6mm 8mm 6mm 8mm; size: A4; }
          html, body {
            background: white !important;
            color: black !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            min-height: 0 !important;
            -webkit-text-size-adjust: 100% !important;
            text-size-adjust: 100% !important;
          }
          #print-area, #standard-tax-invoice-container, #standard-tax-invoice-container * {
            visibility: visible;
            box-sizing: border-box !important;
            min-height: 0 !important;
            max-height: none !important;
          }
          .print\\:hidden, #app-navigation, header, aside, button {
            display: none !important;
          }
          #standard-tax-invoice-container {
            border: none !important;
            padding: 4mm 6mm !important;
            margin-left: auto !important;
            margin-right: auto !important;
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
            height: auto !important;
            min-height: 0 !important;
          }
        }
      `}} />
    </div>
  );
}
