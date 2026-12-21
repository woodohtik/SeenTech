import React from 'react';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { Printer } from 'lucide-react';
import { sellerForInvoice } from '../../utils/sellerDetails';
import { dayMonthYear } from '../../lib/dateText';
import { inferLineTaxType } from '../../utils/lineTaxType';
import { allocateInvoiceLines, totalsFromLines, useInvoiceLayout, type InvoiceLayoutState } from '../../lib/invoiceLayout';
import { invoiceOfferRows, type InvoiceOffer } from '../../lib/offers/invoiceOffers';
import { generateZatcaQR } from '../../services/zatcaService';
import { calculateItemTax } from '../../utils/b2bHelper';
import { computePaidRemaining } from '../../utils/cartTotals';
import { amountInWords } from '../../shared/amountInWords';
import { CurrencySymbol } from '../CurrencySymbol';
import { A4Pages } from './a4/A4Pages'; import { InvoiceOrderNote } from './InvoiceOrderNote';
import { sellerParty } from './standardInvoiceParties';
import type { ProductTaxType } from '../../types';

/**
 * The tax invoice for a business (B2B), on fixed A4 pages
 * (seen-b2b-tax-invoice-official-task.md, phase 2, after its mockup): the
 * seller's header, a strip of four (number, issued, supplied, payment), the
 * seller's and the buyer's boxes, the table with its discount column, then the
 * QR with the amount in words beside the totals, the bank line, and a footer
 * with the page number. No made-up value: an empty field is left out.
 */
export interface InvoiceItem {
  id?: string;
  name: string;
  quantity: number;
  unitPrice: number; // Price as configured on the product -- its tax treatment is taxType, not assumed.
  /** Left out: read from the invoice's totals (inferLineTaxType). */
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
  /** The national address in full (the box); an old free-text address when there is none. */
  address: string;
  addressEn?: string;
  /** The short line under the name in the header: «الرياض، حي الرمال، 13256». */
  headerLine?: string;
  crNumber?: string;
  phone?: string;
  email?: string;
  /** Grouped by four, only when the shop saved a valid one (Q4). */
  iban?: string;
  bankName?: string;
}

export interface BuyerInfo {
  name: string;
  nameEn?: string;
  vatNumber?: string;
  /** The national address in full. */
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
    vatAmount: number;
    grandTotal: number;
    paidAmount?: number;
    remainingAmount?: number;
  };
  qrCodeBase64?: string;
  /** The order's offers (applied_offers), printed in the totals (seen-promotional-offers-task.md). */
  offers?: InvoiceOffer[];
  orderId?: string;
  onPrint?: () => void;
  hidePrintButton?: boolean; note?: string; // note: the order's own for the customer (seen-order-invoice-note-task.md)
  /** Kept for the callers; the buyer's box is always on a tax invoice for a business. */
  showCustomerName?: boolean;
  logoBorder?: boolean;
  showMeasurements?: boolean;
  /** Print each line's specs under its name (default: the layout's). */
  showItemSpecs?: boolean;
  /** Fraction (e.g. 0.15 for 15%), not a percentage. Left out: the shop's rate. */
  vatRate?: number;
  /** The layout to print with (the settings preview passes its unsaved edits); left out: the shop's. */
  layout?: InvoiceLayoutState;
}

const money = (n: number) => (Number.isFinite(n) ? n : 0).toFixed(2);
const present = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** A number on the invoice: its own direction, digits of one width (phase 2 item 6). */
const Num = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span dir="ltr" className={`inv-num${className ? ` ${className}` : ''}`}>{children}</span>
);
const Money = ({ value, sign = '' }: { value: number; sign?: string }) => (
  <span className="inv-money"><Num>{sign}{money(value)}</Num> <CurrencySymbol className="inv-sar" /></span>
);
const En = ({ children }: { children: React.ReactNode }) => <span className="inv-en" dir="ltr">{children}</span>;

function Party({ title, en, party }: { title: string; en: string; party: { name: string; vatNumber?: string; crNumber?: string; address?: string } }) {
  const rows: Array<[string, React.ReactNode]> = [];
  if (present(party.name)) rows.push(['الاسم', party.name]);
  if (present(party.vatNumber)) rows.push(['الرقم الضريبي', <Num key="v">{party.vatNumber}</Num>]);
  if (present(party.crNumber)) rows.push(['السجل التجاري', <Num key="c">{party.crNumber}</Num>]);
  if (present(party.address)) rows.push(['العنوان الوطني', party.address]);
  return (
    <section className="inv-party" data-party={en.toLowerCase()}>
      <h3><span>{title}</span><En>{en}</En></h3>
      <dl>{rows.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
    </section>
  );
}

export default function TaxInvoice({
  invoiceNumber,
  issueDate,
  supplyDate,
  paymentMethod,
  seller: rawSeller,
  buyer,
  items,
  totals,
  qrCodeBase64,
  offers,
  onPrint,
  hidePrintButton = false, note,
  logoBorder: logoBorderProp,
  showMeasurements: showMeasurementsProp,
  showItemSpecs: showItemSpecsProp,
  vatRate: vatRateProp,
  layout: layoutProp,
}: TaxInvoiceProps) {
  const { t } = useTranslation();
  const shopLayout = useInvoiceLayout();
  const layout = layoutProp ?? shopLayout;
  const logoBorder = logoBorderProp ?? layout.header.logoBorder;
  const showMeasurements = showMeasurementsProp ?? layout.columns.showMeasurements;
  const showItemSpecs = showItemSpecsProp ?? layout.columns.showItemSpecs;
  const vatRate = vatRateProp ?? layout.shopVatRate;
  const fallbackTaxType = inferLineTaxType(items, totals, vatRate);

  // P6 (ZATCA-16): the shop's official details win; the layout fills an empty one and chooses the logo.
  // The national address, CR and bank come from the shop's row when the caller has none.
  const official = { ...rawSeller, ...sellerForInvoice(rawSeller, layout.header), logoUrl: layout.header.logoUrl || rawSeller.logoUrl };
  const fromShop = layout.shopRow ? sellerParty(layout.shopRow, official.name, official.vatNumber) : null;
  const seller = {
    ...official,
    crNumber: rawSeller.crNumber || fromShop?.crNumber || '',
    // A caller that built the seller (TaxInvoiceModal: sellerParty) gives its header line too; else the shop's national address.
    address: (present(rawSeller.headerLine) ? rawSeller.address : fromShop?.address || rawSeller.address) || '',
    headerLine: rawSeller.headerLine || fromShop?.headerLine || '',
    iban: rawSeller.iban || fromShop?.iban || '',
    bankName: rawSeller.bankName || fromShop?.bankName || '',
  };

  const computedTotals = totals || totalsFromLines(items, fallbackTaxType, vatRate);
  const allocated = allocateInvoiceLines(
    items.map((item) => ({ unitPrice: item.unitPrice, quantity: item.quantity, taxType: item.taxType || fallbackTaxType, offerDiscount: item.offerDiscount })),
    { subtotal: computedTotals.subtotal, discount: computedTotals.discount, vatAmount: computedTotals.vatAmount },
    vatRate,
  );
  const offerRows = invoiceOfferRows(offers, allocated.reduce((s, l) => s + l.offerShare, 0));
  const { paidAmount, remainingAmount } = computePaidRemaining(computedTotals.grandTotal, totals?.paidAmount, totals?.remainingAmount);

  const issued = new Date(issueDate || new Date().toISOString());
  const supplied = new Date(supplyDate || issueDate || new Date().toISOString());
  const issuedTime = issued.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const finalQr = qrCodeBase64 || generateZatcaQR(seller.name, seller.vatNumber, issued.toISOString(), computedTotals.grandTotal.toFixed(2), computedTotals.vatAmount.toFixed(2));
  const ratePct = Math.round(vatRate * 100);

  const header = (
    <header className="inv-top">
      <div className="inv-seller">
        {present(seller.logoUrl) && (
          <img src={seller.logoUrl} alt="" className={`inv-logo${logoBorder ? ' inv-logo-border' : ''}`} referrerPolicy="no-referrer" crossOrigin="anonymous" />
        )}
        <div>
          <h2 className="inv-sname">{seller.name}</h2>
          {present(seller.vatNumber) && <div>الرقم الضريبي: <Num>{seller.vatNumber}</Num> <En>VAT No.</En></div>}
          {present(seller.crNumber) && <div>السجل التجاري: <Num>{seller.crNumber}</Num> <En>CR No.</En></div>}
          {(present(seller.headerLine) || present(seller.phone)) && (
            <div>{seller.headerLine}{present(seller.headerLine) && present(seller.phone) && ' · '}{present(seller.phone) && <Num>{seller.phone}</Num>}</div>
          )}
        </div>
      </div>
      <div className="inv-title"><h1>فاتورة ضريبية</h1><En>Tax Invoice</En></div>
    </header>
  );

  const meta = (
    <div className="inv-meta">
      <div><span className="inv-lab">رقم الفاتورة <En>Invoice No.</En></span><b><Num>{invoiceNumber}</Num></b></div>
      <div><span className="inv-lab">تاريخ الإصدار <En>Issue Date</En></span><b><Num>{dayMonthYear(issued)} {issuedTime}</Num></b></div>
      <div><span className="inv-lab">تاريخ التوريد <En>Supply Date</En></span><b><Num>{dayMonthYear(supplied)}</Num></b></div>
      <div><span className="inv-lab">طريقة الدفع <En>Payment</En></span><b>{paymentMethod}</b></div>
    </div>
  );

  const parties = (
    <div className="inv-parties">
      <Party title="البائع" en="Seller" party={seller} />
      <Party title="المشتري" en="Buyer" party={buyer} />
    </div>
  );

  const head = (
    <tr>
      <th style={{ width: 26 }}>#</th>
      <th className="inv-desc">الوصف<En>Description</En></th>
      <th>الكمية<En>Qty</En></th>
      <th>سعر الوحدة<En>Unit Price</En></th>
      <th>الخصم<En>Discount</En></th>
      <th>المبلغ الخاضع<En>Taxable</En></th>
      <th>النسبة<En>VAT %</En></th>
      <th>الضريبة<En>VAT</En></th>
      <th>الإجمالي<En>Total</En></th>
    </tr>
  );

  const rows = items.map((item, i) => {
    const line = allocated[i];
    const unit = calculateItemTax(item.unitPrice, item.taxType || fallbackTaxType, vatRate, 1).basePrice;
    const specs = showItemSpecs && present(item.specs) ? item.specs : '';
    const measures = showMeasurements && item.measurements?.length ? item.measurements : [];
    return (
      <tr key={i}>
        <td><Num>{i + 1}</Num></td>
        <td className="inv-desc">
          <span className="inv-item">{item.name}</span>
          {specs && <span className="inv-sub">{specs}</span>}
          {measures.length > 0 && (
            <span className="inv-sub inv-measures">
              {measures.map((m, mi) => <span key={mi}>{m.label}: <Num>{m.value}</Num></span>)}
            </span>
          )}
        </td>
        <td><Num>{item.quantity}</Num></td>
        <td><Num>{money(unit)}</Num></td>
        <td><Num>{money(line.offerShare + line.discountShare)}</Num></td>
        <td><Num>{money(line.taxable)}</Num></td>
        <td><Num>{Math.round(line.vatRate * 100)}%</Num></td>
        <td><Num>{money(line.vat)}</Num></td>
        <td><b><Num>{money(line.total)}</Num></b></td>
      </tr>
    );
  });

  const totalsBlock = (
    <div className="inv-after">
      <div className="inv-qrbox">
        <QRCodeSVG value={finalQr} size={104} level="M" className="inv-qr" />
        <div className="inv-words" data-amount-words="">
          <b>المبلغ كتابةً:</b> {amountInWords(computedTotals.grandTotal)}.
          <br />العملة: ريال سعودي (SAR).
        </div>
      </div>
      <div className="inv-tot">
        <div><span>الإجمالي غير شامل الضريبة <En>Total excl. VAT</En></span><Money value={computedTotals.subtotal} /></div>
        {offerRows.map((o, i) => (
          <div key={`o${i}`}><span>عرض: {o.name}{o.licenseNo ? <> · ترخيص <Num>{o.licenseNo}</Num></> : null} <En>Offer</En></span><Money value={o.net} sign="-" /></div>
        ))}
        <div><span>الخصم <En>Discount</En></span><Money value={computedTotals.discount} /></div>
        <div><span>المبلغ الخاضع للضريبة <En>Taxable amount</En></span><Money value={computedTotals.taxableAmount} /></div>
        <div><span>ضريبة القيمة المضافة <Num>{ratePct}%</Num> <En>VAT</En></span><Money value={computedTotals.vatAmount} /></div>
        <div className="inv-grand"><span>الإجمالي شامل الضريبة <En>Total incl. VAT</En></span><Money value={computedTotals.grandTotal} /></div>
        <div><span>المدفوع <En>Paid</En></span><Money value={paidAmount} /></div>
        <div className={remainingAmount > 0 ? 'inv-due' : undefined}><span>المتبقي <En>Balance due</En></span><Money value={remainingAmount} /></div>
      </div>
    </div>
  );

  const after: React.ReactNode[] = [totalsBlock, ...(note?.trim() ? [<InvoiceOrderNote key="note" note={note} variant="a4" />] : [])];
  if (present(seller.iban)) {
    after.push(
      <div className="inv-bank" data-bank="">
        التحويل البنكي: {[seller.bankName, seller.name].filter(present).join(' · ')} · <Num>{seller.iban}</Num>
      </div>,
    );
  }
  if (present(layout.footer.returnPolicy)) {
    after.push(<div className="inv-policy" data-testid="invoice-return-policy">{layout.footer.returnPolicy}</div>);
  }

  return (
    <div id="standard-tax-invoice-container" className="inv-root" dir="rtl">
      {!hidePrintButton && (
        <div className="inv-actions print:hidden" data-no-print="">
          <button type="button" onClick={() => (onPrint ? onPrint() : window.print())}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand text-white rounded-xl font-bold text-sm">
            <Printer size={16} aria-hidden="true" />
            <span>{t('printing.print_invoice')}</span>
          </button>
        </div>
      )}
      <style>{INVOICE_CSS}</style>
      <A4Pages
        top={[header, meta, parties]}
        head={head}
        rows={rows}
        after={after}
        footer={(page, pages) => (
          <div className="inv-foot">
            <span>فاتورة ضريبية صادرة إلكترونياً من نظام سين</span>
            <span data-page-number="">صفحة <Num>{page}</Num> من <Num>{pages}</Num></span>
          </div>
        )}
      />
    </div>
  );
}

/* The mockup's look (docs/tasks/reference/seen-b2b-tax-invoice-official-mockup.html), paper sizes. */
const INVOICE_CSS = `
.inv-root{--ink:#0f172a;--muted:#475569;--soft:#64748b;--line:#cbd5e1;--hair:#e2e8f0;--head:#f1f5f9;width:100%;font-size:11.5px;line-height:1.55;color:var(--ink)}
.inv-actions{display:flex;justify-content:flex-start;margin-bottom:12px}
.inv-root .a4-page{font-size:11.5px;line-height:1.55}
.inv-en{font-size:9.5px;color:var(--soft);font-weight:500;unicode-bidi:isolate}
.inv-num{font-variant-numeric:tabular-nums;unicode-bidi:isolate}
.inv-money{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.inv-sar{height:1.05em;width:auto}
.inv-top{display:grid;grid-template-columns:1fr auto;gap:18px;align-items:start;border-bottom:2px solid var(--ink);padding-bottom:14px}
.inv-seller{display:flex;gap:12px;align-items:flex-start}
.inv-logo{width:60px;height:60px;object-fit:contain;flex-shrink:0;border-radius:8px}
.inv-logo-border{border:1px solid var(--hair)}
.inv-sname{margin:0;font-size:16px;font-weight:700}
.inv-title{text-align:left}
.inv-title h1{margin:0;font-size:22px;font-weight:700;text-align:left}
.inv-title .inv-en{display:block;font-size:12px;letter-spacing:.12em;text-transform:uppercase;text-align:left}
.inv-meta{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--line);border-radius:6px;overflow:hidden}
.inv-meta>div{padding:7px 10px;border-inline-start:1px solid var(--line)}
.inv-meta>div:first-child{border-inline-start:none}
.inv-meta b{display:block;font-size:12.5px;margin-top:2px}
.inv-lab{font-weight:600;color:var(--muted);font-size:10.5px}
.inv-parties{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.inv-party{border:1px solid var(--line);border-radius:6px;overflow:hidden}
.inv-party h3{margin:0;background:var(--head);padding:6px 10px;font-size:12px;font-weight:700;display:flex;justify-content:space-between;border-bottom:1px solid var(--line)}
.inv-party dl{margin:0;padding:6px 10px;display:grid;grid-template-columns:auto 1fr;gap:3px 10px}
.inv-party dt{color:var(--muted);font-weight:600;font-size:10.5px}
.inv-party dd{margin:0;font-weight:600}
/* not index.css's screen table sizes */.inv-root .a4-table th{background:var(--head);border:1px solid var(--line);padding:6px!important;height:auto!important;font-size:10.5px!important;line-height:1.35;font-weight:700;text-align:center;vertical-align:bottom}
.inv-root .a4-table th .inv-en{display:block;font-size:8.5px}
.inv-root .a4-table td{border:1px solid var(--line);padding:6px!important;font-size:11.5px!important;line-height:1.45;text-align:center;vertical-align:top}
.inv-root .a4-table .inv-desc{text-align:right}
.inv-item{display:block;font-weight:600}
.inv-sub{display:block;font-size:10px;color:var(--muted)}
.inv-measures{display:flex;flex-wrap:wrap;gap:2px 12px}
.inv-after{display:grid;grid-template-columns:1fr 300px;gap:14px}
.inv-qrbox{display:flex;gap:12px;align-items:flex-start}
.inv-qr{width:104px;height:104px;border:1px solid var(--hair);padding:4px;border-radius:4px;flex-shrink:0;background:#fff}
.inv-words{font-size:11px;color:var(--muted)}
.inv-words b{color:var(--ink)}
.inv-tot{border:1px solid var(--line);border-radius:6px;overflow:hidden}
.inv-tot>div{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid var(--hair)}
.inv-tot>div:first-child{border-top:none}
.inv-tot .inv-grand{background:var(--ink);color:#fff;font-weight:700;font-size:13px}
.inv-tot .inv-grand .inv-en{color:#cbd5e1}
.inv-tot .inv-due{color:#b91c1c;font-weight:700}
.inv-bank{border:1px dashed var(--line);border-radius:6px;padding:7px 10px;font-size:10.5px;color:var(--muted)}
.inv-policy{font-size:10.5px;color:var(--muted);white-space:pre-line}
.inv-foot{height:100%;display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid var(--line);font-size:9.5px;color:var(--soft)}
@media print{
  #seen-print-root .inv-root .a4-table th,#seen-print-root .inv-root .a4-table td{padding:6px!important}
  #seen-print-root .inv-root svg{height:revert!important}
  #seen-print-root .inv-root .inv-sar{height:1.05em!important}
  #seen-print-root .inv-root .inv-qr{height:104px!important}
  #seen-print-root .inv-root .inv-tot .inv-grand,#seen-print-root .inv-root .inv-tot .inv-grand *{color:#fff!important}
  .inv-root .inv-tot .inv-grand,.inv-root .inv-party h3,.inv-root .a4-table th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;
