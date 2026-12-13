import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase/client';
import { Download, ShoppingBag, Loader2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { generateZatcaQR } from '../services/zatcaService';
import { documentKind, isTaxKind } from '../shared/documentKind';
import { CurrencySymbol } from '../components/CurrencySymbol';
import { useDirection } from '../lib/direction';
import { dateTimeText } from '../lib/dateText';
import PublicLanguageSwitch from '../components/public/PublicLanguageSwitch';
import { invoicePaymentLabels, type PaymentLine } from '../utils/paymentStatus';

export default function PublicInvoice() {
  const { t, dir } = useDirection();
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<any>(null);
  const [tenant, setTenant] = useState<any>(null);
  const [customer, setCustomer] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [invoice, setInvoice] = useState<{ invoiceNumber?: string; qr?: string | null } | null>(null);
  const [pdfError, setPdfError] = useState(false);

  useEffect(() => {
    const fetchInvoice = async () => {
      if (!id) {
        setError(t('public_invoice.invalid_link'));
        setLoading(false);
        return;
      }

      
      try {
        const response = await fetch(`/api/public/invoices/${id}`);
        if (!response.ok) {
          setError(t('public_invoice.invoice_not_found'));
          setLoading(false);
          return;
        }
        
        const data = await response.json();
        
        setOrder(data.order);
        setTenant(data.tenant);
        setInvoice(data.invoice ?? null);
        setCustomer(data.customer);

      } catch (err: any) {
        setError(t('public_invoice.load_error'));
      } finally {
        setLoading(false);
      }
    };

    fetchInvoice();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center" dir={dir}>
        <div className="w-16 h-16 bg-brand/10 text-brand rounded-full flex items-center justify-center mb-4">
          <Loader2 className="animate-spin w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 mb-2">{t('public_invoice.retrieving')}</h1>
        <p className="text-slate-500">{t('public_invoice.please_wait')}</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center" dir={dir}>
        <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center mb-4">
          <ShoppingBag size={32} />
        </div>
        <h1 className="text-xl font-bold text-slate-900 mb-2">{error || t('public_invoice.invoice_missing')}</h1>
        <p className="text-slate-500">{t('public_invoice.invalid_or_deleted')}</p>
      </div>
    );
  }

  const invoiceDate = new Date(order.orderDate || new Date().toISOString());
  
  // P4 (UX-14): a shop that is not tax-registered issues a receipt, with no
  // tax line and no QR; a registered one shows its invoice's own QR, never one
  // built here with a placeholder VAT number.
  // seen-simplified-invoice-no-trn-task.md: the kind from the one rule (shared/documentKind) --
  // without a VAT number still the simplified tax invoice (Q5), its QR's field 2 empty.
  const payments: PaymentLine[] = Array.isArray(order.payments) ? order.payments : [];
  const paidSum = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const paymentLine = paidSum > 0.005 ? invoicePaymentLabels(null, Number(order.totalAmount || 0), paidSum, t, payments) : null;
  const kind = documentKind({ taxEnabled: tenant?.isTaxEnabled !== false, vatAmount: Number(order.vatAmount || 0), vatNumber: tenant?.vatNumber });
  const isTaxed = isTaxKind(kind);
  const zatcaQR: string | null = isTaxed
    ? (invoice?.qr || generateZatcaQR(
      tenant?.storeName || '',
      tenant?.vatNumber || '',
      invoiceDate.toISOString(),
      Number(order.totalAmount || 0).toFixed(2),
      Number(order.vatAmount || 0).toFixed(2)
    ))
    : null;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setPdfError(false);
    const element = document.getElementById('digital-invoice-content');
    
    if (element) {
      const opt = {
        margin: 0,
        filename: `invoice-${order.orderNumber}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
      };
      
      try {
        const { default: html2pdf } = await import('html2pdf.js');
        await html2pdf().from(element).set(opt).save();
      } catch (err) {
        console.error('Error generating PDF', err);
        setPdfError(true);
      }
    }
    setDownloading(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 font-sans flex flex-col" dir={dir}>
      <PublicLanguageSwitch className="mb-3" />
      <div className="max-w-md w-full mx-auto mb-6 flex justify-between items-center">
        <h1 className="text-lg font-bold text-slate-900">{t('public_invoice.digital_access')}</h1>
        <button 
          onClick={handleDownloadPdf}
          disabled={downloading}
          className="flex items-center gap-2 bg-brand text-white px-4 py-2 rounded-xl text-sm font-bold shadow-sm hover:bg-brand/90 transition disabled:opacity-70"
        >
          {downloading ? <Loader2 className="animate-spin w-4 h-4" /> : <Download size={16} />}
          <span>{downloading ? t('common.loading') : t('public_invoice.download_pdf')}</span>
        </button>
      </div>
      {pdfError && (
        <p role="alert" className="max-w-md w-full mx-auto mb-3 text-sm font-bold text-red-600 text-center">{t('public_invoice.download_failed')}</p>
      )}

      <div id="digital-invoice-content" dir="rtl" className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-3xl shadow-sm p-6">
        {/* Header Block */}
        <div className="text-center mb-6 border-b border-dashed border-slate-300 pb-5">
          {tenant?.logoUrl ? (
            <img
              src={tenant.logoUrl}
              alt="Seller Logo"
              className="w-16 h-16 object-contain rounded-xl border border-slate-100 p-1 mx-auto mb-3"
              referrerPolicy="no-referrer"
              crossOrigin="anonymous"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mx-auto mb-3">
              <ShoppingBag size={24} />
            </div>
          )}
          
          <h2 className="text-base font-black text-slate-900 leading-tight">{tenant?.storeName || 'المتجر'}</h2>
          {tenant?.storeNameEn && <h3 className="text-xs font-semibold text-slate-500 tracking-wide mt-0.5">{tenant.storeNameEn}</h3>}
          
          <div className="text-[11px] text-slate-500 mt-2 space-y-0.5">
            <p>{tenant?.address || ''}</p>
            {tenant?.phone && <p dir="ltr">Tel: {tenant.phone}</p>}
            {isTaxed && <p data-vat-number-line className="mt-1 font-bold">الرقم الضريبي / VAT: <span className="font-mono inline-block min-w-[30mm]">{kind === 'tax' ? tenant?.vatNumber : ''}</span></p>}
          </div>

          <div className="mt-4 inline-block bg-slate-100 px-4 py-1.5 rounded-lg border border-slate-200">
            <h1 className="text-xs font-black text-slate-800">{isTaxed ? 'فاتورة ضريبية مبسطة' : 'إيصال'}</h1>
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 font-sans">{isTaxed ? 'Simplified Tax Invoice' : 'Receipt'}</p>
          </div>
        </div>

        {/* Invoice Metadata */}
        <div className="space-y-1.5 mb-5 border-b border-dashed border-slate-200 pb-4 text-[11px]">
          <div className="flex justify-between">
            <span className="text-slate-500">رقم الفاتورة / Invoice No:</span>
            <span className="font-mono font-bold text-slate-900 uppercase">#{order.orderNumber}</span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-500">تاريخ الإصدار / Issue Date:</span>
            <span className="font-bold text-slate-800">{dateTimeText(invoiceDate)}</span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-500">العميل / Customer:</span>
            <span className="font-bold text-slate-800">{customer?.name || 'عميل نقدي'}</span>
          </div>
        </div>

        {/* Items Line — quantity is folded into the name as "2 × المنتج"
            instead of occupying its own column. */}
        <div className="mb-5 border-b border-dashed border-slate-200 pb-4 space-y-1.5">
          <div className="flex justify-between items-end text-[9px] font-black text-slate-500 uppercase tracking-wide border-b pb-1.5 gap-1">
            <span className="flex-1 min-w-0 text-right">الصنف / Item</span>
            <span className="w-14 shrink-0 text-center">السعر</span>
            <span className="w-16 shrink-0 text-left">المجموع</span>
          </div>

          {(order.items || []).map((item: any, idx: number) => {
            const qty = item.quantity || 1;
            const price = item.price || 0;
            const total = qty * price;
            return (
              <div key={idx} className="flex justify-between items-start text-[10px] py-0.5 text-slate-700 gap-1">
                <span className="flex-1 min-w-0 text-right font-bold text-slate-900 leading-snug">
                  <span className="font-mono text-slate-500" dir="ltr">{qty} ×</span>{' '}
                  {item.name || item.fabricName || 'منتج'}
                </span>
                <span className="w-14 shrink-0 text-center font-mono text-slate-500 inline-flex items-center justify-center gap-0.5">
                  {price.toFixed(2)}<CurrencySymbol className="h-[1em] w-auto shrink-0" />
                </span>
                <span className="w-16 shrink-0 text-left font-mono font-bold text-slate-900 inline-flex items-center justify-end gap-0.5">
                  {total.toFixed(2)}<CurrencySymbol className="h-[1em] w-auto shrink-0" />
                </span>
              </div>
            );
          })}
        </div>

        {/* Mini Totals Breakdown */}
        <div className="space-y-2 border-b border-dashed border-slate-200 pb-4 mb-5 text-[11px]">
          <div className="flex justify-between text-slate-500">
            <span>المجموع غير شامل الضريبة:</span>
            <span className="font-mono font-bold inline-flex items-center gap-1">{(Number(order.totalAmount) - Number(order.vatAmount || 0)).toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto shrink-0" /></span>
          </div>

          {isTaxed && <div className="flex justify-between text-slate-500">
            <span>ضريبة القيمة المضافة ({Number(order.taxRatePercent ?? 0)}%):</span>
            <span className="font-mono font-bold inline-flex items-center gap-1">{Number(order.vatAmount || 0).toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto shrink-0" /></span>
          </div>}

          <div className="flex justify-between text-base font-black text-slate-900 pt-1.5 border-t border-dotted border-slate-200">
            <span>الإجمالي المستحق / Total:</span>
            <span className="font-mono inline-flex items-center gap-1">{Number(order.totalAmount || 0).toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto shrink-0" /></span>
          </div>
        </div>

        {/* Every way it was paid, with its amount (seen-full-live-test-2026-12-13-task.md, م1); nothing paid, no line. */}
        {paymentLine && (
          <div data-payment-line className="flex justify-between gap-3 text-[11px] text-slate-600 mb-5">
            <span className="shrink-0">طريقة الدفع / Payment:</span>
            <span className="font-bold text-end">{paymentLine.ar} <span className="text-slate-400 font-normal" dir="ltr">{paymentLine.en}</span></span>
          </div>
        )}

        {/* ZATCA QR Code -- a tax invoice only (P4, UX-14) */}
        {zatcaQR && (
          <div className="flex flex-col items-center justify-center py-2 mb-4">
            <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
              <QRCodeSVG value={zatcaQR} size={110} level="M" />
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-dashed border-slate-300 text-center">
          <p className="font-black text-slate-900 text-[11px] mb-0.5">تم إصدار هذه الفاتورة رقمياً</p>
          <p className="text-[10px] text-slate-500 font-sans uppercase tracking-wider">Digital Invoice</p>
        </div>
      </div>
    </div>
  );
}
