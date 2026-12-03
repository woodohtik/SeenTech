import { ThermalInvoice } from "../printing/InvoiceReceipt";
import { contentReached } from '../../lib/shellLayout';
import { CreditCard, X, CheckCircle2, Banknote, Landmark, Wallet, Printer, Download, Share2, AlertTriangle, Paperclip } from 'lucide-react';
import { PaymentMethod } from '../../types';
import { TaxInvoiceDocument } from '../printing/TaxInvoiceModal';
import { cn } from '../../lib/utils';
import { motion } from 'motion/react';
import { PriceDisplay } from '../PriceDisplay';
import { downloadInvoicePDF } from '../../utils/pdfGenerator';
import type { Customer, TaxInvoice, Tenant } from '../../types';
import type { TFunction } from 'i18next';
import type { InvoiceData } from '../printing/InvoiceReceipt'; import type { CartOffers } from '../../lib/offers/offersCart';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface PosPaymentSheetProps {
  completedOrder: any;
  viewingInvoice: { invoice: TaxInvoice; tenant: Tenant; } | null;
  setViewingInvoice: React.Dispatch<React.SetStateAction<{ invoice: TaxInvoice; tenant: Tenant; } | null>>;
  setIsPaymentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  shouldReduceMotion: boolean | null;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  invoiceData: InvoiceData | null;
  toastError: (messageOrError: unknown, description?: string | undefined) => void;
  handleShareWhatsApp: () => void;
  handleAttachInvoicePdf: () => Promise<void>;
  setCompletedOrder: React.Dispatch<any>;
  selectedCustomer: Customer | null;
  customerUnpaidBalance: number;
  isB2B: boolean;
  setIsB2B: React.Dispatch<React.SetStateAction<boolean>>;
  setB2bData: React.Dispatch<React.SetStateAction<{ companyName: string; trn: string; }>>;
  setIsB2bModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  b2bData: { companyName: string; trn: string; };
  discountType: "percent" | "fixed";
  setDiscountType: React.Dispatch<React.SetStateAction<"percent" | "fixed">>;
  discountValue: number;
  setDiscountValue: React.Dispatch<React.SetStateAction<number>>;
  setPaymentMethod: React.Dispatch<React.SetStateAction<PaymentMethod>>;
  setPaidAmount: React.Dispatch<React.SetStateAction<number>>;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  calculatedDiscountAmount: number;
  /** seen-promotional-offers-task.md: the offers on this sale, a line each. */
  offers?: CartOffers;
  isAutoPrintEnabled: boolean;
  setIsAutoPrintEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  handleCheckout: () => Promise<void>;
  loading: boolean;
}

export default function PosPaymentSheet({ completedOrder, viewingInvoice, setViewingInvoice, setIsPaymentModalOpen, shouldReduceMotion, isRtl, t, invoiceData, toastError, handleShareWhatsApp, handleAttachInvoicePdf, setCompletedOrder, selectedCustomer, customerUnpaidBalance, isB2B, setIsB2B, setB2bData, setIsB2bModalOpen, b2bData, discountType, setDiscountType, discountValue, setDiscountValue, setPaymentMethod, setPaidAmount, totalAmount, paymentMethod, paidAmount, calculatedDiscountAmount, offers, isAutoPrintEnabled, setIsAutoPrintEnabled, handleCheckout, loading }: PosPaymentSheetProps) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end main-900:items-center justify-center overflow-hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => {
          if (completedOrder) return;
          if (viewingInvoice) { setViewingInvoice(null); return; }
          setIsPaymentModalOpen(false);
        }}
      />
      <motion.div
        initial={shouldReduceMotion ? false : { y: contentReached(900) ? 0 : '100%', x: contentReached(900) ? '100%' : 0 }}
        animate={{ y: 0, x: 0 }}
        exit={shouldReduceMotion ? undefined : { y: contentReached(900) ? 0 : '100%', x: contentReached(900) ? '100%' : 0 }}
        transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-surface w-full main-900:w-[450px] main-720:h-auto main-900:h-full h-[90vh] shadow-2xl relative z-10 flex flex-col main-900:rounded-none rounded-t-3xl border-t main-900:border-t-0 main-900:border-r border-border overflow-hidden main-900:mr-auto main-720:max-w-md main-720:rounded-3xl main-720:mb-10 main-900:max-w-none main-900:mb-0 main-900:ml-0"
        dir={isRtl ? 'rtl' : 'ltr'} role="dialog" aria-modal="true" aria-label={t('pos.complete_order')}
      >
        <div className="flex-1 overflow-y-auto p-4 main-900:p-6 pb-24 main-900:pb-6">
        {viewingInvoice ? (
          // Bug report (2026-11-16): settling a customer's debt used
          // to pop up a separate centered TaxInvoiceModal -- now
          // shown inline in this same side drawer, the same way a
          // new sale's own invoice is shown right above, instead of
          // as a popup.
          <TaxInvoiceDocument
            order={viewingInvoice.invoice}
            tenant={viewingInvoice.tenant}
            onClose={() => setViewingInvoice(null)}
          />
        ) : completedOrder ? (
          <div className="flex flex-col items-center text-center space-y-6 mt-12">
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-20 h-20 bg-success/10 rounded-full flex items-center justify-center mb-2"
            >
              <CheckCircle2 size={40} className="text-success" />
            </motion.div>
            <div>
              <h2 className="text-2xl font-black text-content mb-1">{t('pos.invoice_issued')}</h2>
              <p className="text-content-muted">{completedOrder.invoiceNumber}</p>
            </div>
            <div className="w-full max-h-[50vh] overflow-y-auto bg-surface-muted rounded-xl border border-border p-4 flex justify-center custom-scrollbar">
              {invoiceData && <ThermalInvoice data={invoiceData} size="80mm" />}
            </div>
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
                onClick={async () => {
                  try {
                    await downloadInvoicePDF('pos-invoice-print-area', `Invoice-${completedOrder.invoiceNumber}.pdf`);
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
                 className="col-span-2 flex flex-col items-center justify-center p-4 rounded-2xl border border-success/20 hover:border-success hover:bg-success/5 transition-all text-success group"
                 onClick={handleShareWhatsApp}
              >
                <Share2 size={24} className="mb-2 group-hover:scale-110 transition-transform" />
                <span className="text-sm font-bold">{t('pos.share_whatsapp')}</span>
              </button>
            </div>
            <button
              onClick={() => void handleAttachInvoicePdf()}
              className="w-full flex items-center justify-center gap-2 text-content-muted hover:text-content text-sm font-bold py-2 transition-colors"
            >
              <Paperclip size={14} />
              <span>{t('pos.attach_invoice_pdf', 'إرفاق الفاتورة كملف PDF أيضاً')}</span>
            </button>
            <button
              onClick={() => {
                 setCompletedOrder(null);
                 setIsPaymentModalOpen(false);
              }}
              className="w-full mt-4 py-3 bg-surface-muted text-content font-bold rounded-xl hover:bg-border transition-colors"
            >
              {t('pos.close_and_new_order')}
            </button>
          </div>
        ) : (
          // Payment form
          <div className="flex flex-col min-h-full">
            <div className="flex justify-between items-center mb-6 border-b border-border pb-4">
              <h2 className="text-2xl font-black text-content">{t('pos.complete_order')}</h2>
              <button onClick={() => setIsPaymentModalOpen(false)} aria-label={t('common.close')} className="p-2 hover:bg-surface-muted rounded-full">
                <X size={24} />
              </button>
            </div>
            
            <div className="space-y-6 flex-1">
              {/* Customer Unpaid Balance Alert */}
              {selectedCustomer && customerUnpaidBalance > 0 && (
                <div className="bg-[var(--seen-danger-bg)] border border-danger/20 p-4 rounded-2xl flex items-center justify-between text-danger gap-3">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle size={22} />
                    <div>
                      <div className="text-sm font-black">{t('pos.customer_has_due')}</div>
                      <div className="text-sm opacity-80">{selectedCustomer.name}</div>
                    </div>
                  </div>
                  <span className="font-mono font-black text-lg text-danger whitespace-nowrap">
                    <PriceDisplay amount={customerUnpaidBalance} />
                  </span>
                </div>
              )}
    
              {/* Invoice Type */}
              <div data-vat-only className="bg-surface p-4 rounded-2xl border border-border">
                <label className="block text-sm font-bold text-content mb-3">{t('tax_invoices.invoice_type')}</label>
                <div className="flex bg-surface-muted p-1 rounded-xl">
                  <button
                    className={cn("flex-1 py-2 text-sm font-bold rounded-lg transition-colors", !isB2B ? "bg-surface shadow-sm text-brand" : "text-content-muted hover:text-content")}
                    onClick={() => {
                      setIsB2B(false);
                      setB2bData({ companyName: '', trn: '' });
                    }}
                  >
                    {t('pos.simple_invoice')}
                  </button>
                  <button
                    className={cn("flex-1 py-2 text-sm font-bold rounded-lg transition-colors", isB2B ? "bg-surface shadow-sm text-brand" : "text-content-muted hover:text-content")}
                    onClick={() => {
                      setIsB2B(true);
                      setIsB2bModalOpen(true);
                    }}
                  >
                    {t('pos.b2b_invoice')}
                  </button>
                </div>
                {isB2B && b2bData.companyName && (
                  <div className="mt-3 p-3 bg-brand/5 border border-brand/20 rounded-xl text-sm">
                     <div className="flex justify-between items-center mb-1">
                       <span className="font-bold text-brand">{b2bData.companyName}</span>
                       <button onClick={() => setIsB2bModalOpen(true)} className="text-brand text-sm font-bold hover:underline">{t('common.edit')}</button>
                     </div>
                     <div className="text-content-muted">{t('pos.trn_label')} {b2bData.trn}</div>
                  </div>
                )}
              </div>
    
              {/* Discount */}
              <div className="bg-surface p-4 rounded-2xl border border-border">
                <div className="flex justify-between items-center mb-3">
                  <label className="text-sm font-bold text-content">{t('pos.discount')}</label>
                  <div className="flex bg-surface-muted rounded-lg p-0.5">
                    <button
                      type="button"
                      className={cn(
                        "px-3 py-2.5 min-h-[40px] text-sm font-bold rounded-md transition-all",
                        discountType === 'percent' ? "bg-brand text-white shadow-sm" : "text-content-muted hover:text-content"
                      )}
                      onClick={() => {
                        setDiscountType('percent');
                        if (discountValue > 100) setDiscountValue(100);
                      }}
                    >
                      {t('settings_page.staff.commissions.percentage')}
                    </button>
                    <button
                      type="button"
                      className={cn(
                        "px-3 py-2.5 min-h-[40px] text-sm font-bold rounded-md transition-all",
                        discountType === 'fixed' ? "bg-brand text-white shadow-sm" : "text-content-muted hover:text-content"
                      )}
                      onClick={() => setDiscountType('fixed')}
                    >
                      {t('settings_page.staff.commissions.fixed_amount')}
                    </button>
                  </div>
                </div>
                <div className="flex items-center bg-surface border border-border rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-brand/20 focus-within:border-brand transition-all" dir="ltr">
                  <button
                    type="button"
                    onClick={() => setDiscountValue(Math.max(0, (discountValue || 0) - 1))}
                    aria-label={t('pos.decrease_quantity')}
                    className="w-11 h-11 shrink-0 flex items-center justify-center text-content-muted hover:bg-surface-muted hover:text-content transition-colors"
                  >-</button>
                  <input
                    type="number"
                    min="0"
                    max={discountType === 'percent' ? "100" : undefined}
                    value={discountValue || ''}
                    onChange={(e) => {
                       let val = Number(e.target.value);
                       if (discountType === 'percent' && val > 100) val = 100;
                       setDiscountValue(val);
                    }}
                    placeholder="0"
                    className="w-full min-w-0 flex-1 bg-transparent border-none outline-none focus:ring-0 py-3 px-2 text-center tabular-nums font-semibold text-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setDiscountValue(discountType === 'percent' ? Math.min(100, (discountValue || 0) + 1) : (discountValue || 0) + 1)}
                    aria-label={t('pos.increase_quantity')}
                    className="w-11 h-11 shrink-0 flex items-center justify-center text-content-muted hover:bg-surface-muted hover:text-content transition-colors"
                  >+</button>
                </div>
              </div>
    
              {/* Payment Method */}
              <div className="bg-surface p-4 rounded-2xl border border-border">
                <label className="block text-sm font-bold text-content mb-3">{t('pos.payment_method')}</label>
                <div className="grid grid-cols-2 main-640:grid-cols-4 gap-2">
                  {[
                    { id: 'cash', label: t('pos.cash'), icon: Banknote },
                    { id: 'network', label: t('pos.card'), icon: CreditCard },
                    { id: 'bank_transfer', label: t('pos.bank_transfer'), icon: Landmark },
                    { id: 'partial', label: t('pos.partial_credit'), icon: Wallet }
                  ].map(method => (
                    <button
                      key={method.id}
                      onClick={() => {
                        setPaymentMethod(method.id as PaymentMethod);
                        if (method.id === 'partial') {
                          setPaidAmount(0);
                        } else {
                          setPaidAmount(totalAmount);
                        }
                      }}
                      className={cn(
                        "flex flex-col items-center justify-center gap-2 p-3 rounded-xl border transition-all",
                        paymentMethod === method.id
                          ? "border-brand bg-brand/5 text-brand font-bold shadow-sm"
                          : "border-border hover:border-brand/50 text-content-muted hover:bg-surface-muted"
                      )}
                    >
                      <method.icon size={20} />
                      <span className="text-sm">{method.label}</span>
                    </button>
                  ))}
                </div>
              </div>
    
              <div className="bg-surface p-4 rounded-2xl border border-border">
                <label className="block text-sm font-bold text-content mb-3">{t('orders.pay_amount_now')}</label>
                <div className="flex items-center bg-surface border border-border rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-brand/20 focus-within:border-brand transition-all" dir="ltr">
                  <button
                    type="button"
                    onClick={() => setPaidAmount(Math.max(0, paidAmount - 10))}
                    aria-label={t('pos.decrease_quantity')}
                    className="w-11 h-11 shrink-0 flex items-center justify-center text-content-muted hover:bg-surface-muted hover:text-content transition-colors"
                  >-</button>
                  <input
                    type="number"
                    value={paidAmount === 0 ? '' : paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value === '' ? 0 : Number(e.target.value))}
                    className="w-full min-w-0 flex-1 bg-transparent border-none outline-none focus:ring-0 p-4 font-black text-2xl text-center tabular-nums"
                    min="0"
                    max={totalAmount}
                  />
                  <button
                    type="button"
                    onClick={() => setPaidAmount(Math.min(totalAmount, paidAmount + 10))}
                    aria-label={t('pos.increase_quantity')}
                    className="w-11 h-11 shrink-0 flex items-center justify-center text-content-muted hover:bg-surface-muted hover:text-content transition-colors"
                  >+</button>
                </div>
              </div>
            </div>
            <div className="absolute bottom-0 right-0 left-0 p-4 main-720:p-6 bg-surface border-t border-border main-720:static main-720:mt-8 main-720:mb-4 main-720:border-none main-720:p-0">
              <div className="hidden main-720:block">
                <div className="flex justify-between items-center mb-2 px-1 text-content-muted">
                  <span>{t('pos.total_required')}</span>
                  <span className="font-bold text-content line-through opacity-70"><PriceDisplay amount={totalAmount + calculatedDiscountAmount} /></span>
                </div>
                {calculatedDiscountAmount > 0 && (
                  <div className="flex justify-between items-center mb-2 px-1 text-danger font-bold">
                    <span>{t('pos.discount')}:</span>
                    <span>-<PriceDisplay amount={calculatedDiscountAmount} /></span>
                  </div>
                )}
                {offers?.applied.map((a) => <div key={a.id} className="flex justify-between items-center gap-2 mb-2 px-1 text-success font-bold"><span className="min-w-0 truncate">{t('offers_ui.applied', { name: a.name })}</span><span className="shrink-0">-<PriceDisplay amount={a.amount} /></span></div>)}
                <div className="flex justify-between items-center bg-surface-muted p-4 rounded-2xl border border-border mb-4">
                  <span className="font-bold text-content">{t('pos.net_amount')}</span>
                  <span className="font-black text-2xl text-brand"><PriceDisplay amount={totalAmount} /></span>
                </div>
              </div>
              
              <div className="main-720:hidden flex justify-between items-center mb-4">
                  <div className="flex flex-col">
                      <span className="text-sm text-content-muted font-bold uppercase">{t('pos.net_payable')}</span>
                      <span className="text-xl font-black text-brand"><PriceDisplay amount={totalAmount} /></span>
                  </div>
                  {totalAmount - paidAmount > 0 && (
                      <div className="flex flex-col items-end">
                          <span className="text-sm text-danger font-bold uppercase">{t('pos.remaining_amount')}</span>
                          <span className="text-lg font-bold text-danger"><PriceDisplay amount={totalAmount - paidAmount} /></span>
                      </div>
                  )}
              </div>
    
              <div className="flex items-center justify-between bg-surface p-4 rounded-xl border border-border mb-4">
                <span className="text-sm font-bold text-content">{t('pos.auto_print_enabled')}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    className="sr-only peer" 
                    checked={isAutoPrintEnabled} 
                    onChange={(e) => {
                      const val = e.target.checked;
                      setIsAutoPrintEnabled(val);
                      localStorage.setItem('pos_auto_print', String(val));
                    }} 
                  />
                  <div className="w-11 h-6 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-surface after:border-border after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand"></div>
                </label>
              </div>
    
              <button
                onClick={handleCheckout}
                disabled={loading}
                className="sticky bottom-0 z-10 w-full py-4 bg-brand text-white rounded-xl main-720:rounded-2xl font-black text-lg hover:bg-brand/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg active:scale-95"
              >
                {loading ? t('common.processing') : (
                  <>
                    <CheckCircle2 size={24} />
                    {t('pos.issue_invoice')}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
    </div>
  );
}
