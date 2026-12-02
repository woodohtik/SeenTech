import React, { useState, useEffect } from 'react';
import { openWhatsApp } from '../utils/whatsapp';
import { ArrowLeft, Search, Filter, Printer, Plus, TrendingUp, TrendingDown, BookOpen, AlertCircle, MessageCircle, Paperclip } from 'lucide-react';
import { CurrencySymbol } from './CurrencySymbol';
import { getSupplierTransactions } from '../services/supplierAccountsService';
import { supplierAccountTotals } from '../utils/supplierAccount';
import { SupplierStatusBadge } from './suppliers/SupplierStatusBadge';
import { SupplierTransaction } from '../types/supplierLedger';
import { supabase } from '../lib/supabase/client';
import DateTimeDisplay from './DateTimeDisplay';
import PaymentVoucherModal from './PaymentVoucherModal';
import { PriceDisplay } from './PriceDisplay';
import { cn, dateTimeText } from '../lib/utils';
import { useDirection, localeOf } from '../lib/direction';
import WhatsAppPhoneModal from './ui/WhatsAppPhoneModal';
import { DatePicker } from './ui/DatePicker';
import { SmartSelect } from './ui/SmartSelect';
import { IconInput } from './ui/IconInput';
import { shareOrDownloadInvoicePDF } from '../utils/pdfGenerator';
import { formatSaudiPhone } from '../utils/phoneUtils';
import { useToast } from '../contexts/ToastContext';

interface SupplierLedgerProps {
  supplier: {
    id: string;
    name: string;
    phone: string;
    balance: number;
    taxNumber?: string;
    contactPerson?: string;
    address?: string;
  };
  tenantId: string;
  tenantName: string;
  onBack: () => void;
  onReloadSupplier: () => void;
}

export default function SupplierLedger({
  supplier,
  tenantId,
  tenantName,
  onBack,
  onReloadSupplier,
}: SupplierLedgerProps) {
  const { t, dir, locale } = useDirection();
  const { handleError, error: toastError } = useToast();
  const [transactions, setTransactions] = useState<SupplierTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'purchase' | 'payment' | 'adjustment'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isVoucherOpen, setIsVoucherOpen] = useState(false);
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);

  // Load Transactions
  const fetchLedger = async () => {
    setLoading(true);
    try {
      const data = await getSupplierTransactions(
        supplier.id,
        tenantId,
        supplier.name,
        supplier.balance
      );
      setTransactions(data);
    } catch (err) {
      console.error('Failed to load supplier ledger transactions:', err);
      handleError(err, t('procurement.ledger_load_failed', 'تعذّر تحميل حركات كشف حساب المورد'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger();

    if (!tenantId) return;

    // Real-time subscription to update ledger dynamically when transactions or suppliers change
    const channelName = `supplier-ledger-${supplier.id}`;
    const ledgerChannel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'supplier_transactions', filter: `tenant_id=eq.${tenantId}` },
        (payload: any) => {
          // If transaction belongs to this supplier or is modified, reload ledger
          if (payload.new && payload.new.supplier_id === supplier.id) {
            fetchLedger();
          } else {
            // Fallback: update on general events for completeness
            fetchLedger();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'suppliers', filter: `id=eq.${supplier.id}` },
        () => {
          fetchLedger();
          onReloadSupplier();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ledgerChannel);
    };
  }, [supplier.id, tenantId]);

  const handleVoucherSuccess = () => {
    fetchLedger();
    onReloadSupplier();
  };

  // Sort the full set of transactions chronologically to compute standard ledger running balances
  const sortedAllTransactions = [...transactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let runningBalanceAccumulator = 0;
  const transactionsWithCorrectBalances = sortedAllTransactions.map((tx) => {
    runningBalanceAccumulator = runningBalanceAccumulator + Number(tx.credit || 0) - Number(tx.debit || 0);
    return {
      ...tx,
      running_balance: Number(runningBalanceAccumulator.toFixed(2))
    };
  });

  // Accounting aggregates calculation
  // The cards come from the same lines as the table, so the two cannot
  // disagree; a return is not money paid (seen-live-audit-round3-2026-12-03-task.md M3, M4).
  const totals = supplierAccountTotals(transactionsWithCorrectBalances);
  const ledgerBalance = totals.balance;

  // Filter transactions
  const filteredTransactions = transactionsWithCorrectBalances.filter((tx) => {
    // 1. Search notes or references
    const text = (tx.notes || '').toLowerCase() + (tx.reference_number || '').toLowerCase();
    const matchesSearch = text.includes(searchTerm.toLowerCase());

    // 2. Filter Type
    const matchesType = typeFilter === 'all' || tx.type === typeFilter;

    // 3. Date check
    const txDate = new Date(tx.date).getTime();
    const matchesStart = !startDate || txDate >= new Date(startDate).getTime();
    // Inclusive end date
    const matchesEnd = !endDate || txDate <= new Date(endDate + 'T23:59:59').getTime();

    return matchesSearch && matchesType && matchesStart && matchesEnd;
  });

  const handlePrintA4 = () => {
    window.print();
  };

  // seen-ux-fixes-batch-task.md #5: the only printing that existed was the
  // full A4 statement (above) or a payment voucher at the moment it's
  // issued -- no way to reprint one historical ledger row by itself. This
  // ledger row IS the authoritative record (supplier_transactions has no
  // foreign key back to a separate purchase-order/payment document), so
  // the reprint is built directly from the row's own fields rather than
  // trying to reconstruct some other source document.
  const handlePrintTransaction = async (tx: SupplierTransaction) => {
    const txDate = new Date(tx.date);
    const { escapeHtml } = await import('../utils/printManager');
    // مراجعة-الفريق-التقني-الكامل-2026-10-19.md (حرجة): tx.notes وsupplier.name
    // حقول حرة يدخلها أي موظف (نموذج أمر شراء/مورد) -- كانتا تُحقنان هنا بلا
    // تهريب، وهذا القالب ينتهي أحياناً في نافذة بنفس أصل التطبيق (انظر تعليق
    // escapeHtml في printManager.ts). كل قيمة مصدرها بيانات المستخدم أدناه
    // تمر عبر escapeHtml الآن؛ القيم الثابتة (تسميات t(...)، أرقام منسَّقة
    // بـtoFixed/toLocaleDateString) لا تحتاجها.
    const row = (label: string, value: string) =>
      `<tr><td style="padding:6px 0;color:#666;font-size:12px;">${label}</td><td style="padding:6px 0;font-weight:bold;font-size:13px;text-align:left;">${value}</td></tr>`;
    const html = `
      <div style="font-family:Tajawal,Arial,sans-serif;direction:rtl;text-align:right;padding:16px;max-width:400px;">
        <h2 style="margin:0 0 2px;">${escapeHtml(tenantName)}</h2>
        <p style="margin:0 0 16px;color:#888;font-size:11px;">${t('procurement.supplier_voucher_reprint_title', 'إعادة طباعة سند حركة')}</p>
        <table style="width:100%;border-collapse:collapse;">
          ${row(t('common.date', 'التاريخ'), txDate.toLocaleDateString(localeOf()))}
          ${row(t('procurement.reference_doc', 'المرجع / السند'), escapeHtml(tx.reference_number))}
          ${row(t('procurement.po_supplier', 'المورد'), escapeHtml(supplier.name))}
          ${row(t('procurement.doc_description', 'الوصف'), escapeHtml(tx.notes || '—'))}
          ${tx.debit > 0 ? row(t('procurement.payments_debit', 'المدفوعات (مدين)'), tx.debit.toFixed(2)) : ''}
          ${tx.credit > 0 ? row(t('procurement.liabilities_credit', 'المطلوبات (دائن)'), tx.credit.toFixed(2)) : ''}
        </table>
        <table style="width:100%;border-collapse:collapse;border-top:1px solid #ddd;margin-top:8px;">
          ${row(t('procurement.balance_due', 'الرصيد المستحق (الذمة)'), tx.running_balance.toFixed(2))}
        </table>
      </div>
    `;
    try {
      const { printHtmlContentDetailed } = await import('../utils/printManager');
      const res = await printHtmlContentDetailed(html, { paperSize: 'A5', title: tx.reference_number });
      if (!res.ok) {
        toastError(res);
      }
    } catch (e) {
      console.error('[SupplierLedger] print transaction error:', e);
      window.print();
    }
  };

  const buildLedgerWhatsAppMessage = () => {
    const today = new Date().toLocaleDateString(localeOf(), { year: 'numeric', month: 'long', day: 'numeric' });

    let message = `*${t('procurement.ledger_of_supplier_at', 'كشف حساب المورد لدى')} ${tenantName}*\n`;
    message += `*${t('procurement.supplier_name', 'المورد')}:* ${supplier.name}\n`;
    message += `*${t('procurement.date_lbl', 'التاريخ')}:* ${today}\n`;
    message += `*${t('procurement.total_balance_due_desc')}:* ${ledgerBalance.toFixed(2)}\n\n`;
    message += `${t('procurement.whatsapp_ledger_thanks', 'وشكراً جزيلاً لكم.')}`;
    return message;
  };

  const proceedToWhatsApp = (phone: string) => {
    openWhatsApp({ phone, message: buildLedgerWhatsAppMessage(), kind: 'internal' });
    setWhatsappModalOpen(false);
  };

  // seen-whatsapp-instant-send-task.md: used to await
  // shareOrDownloadInvoicePDF BEFORE opening WhatsApp -- by the time it
  // resolved, the click's "user activation" window had often already
  // expired, so Chrome/Edge silently blocked the window.open as an
  // unwanted popup with no visible error. Now opens WhatsApp immediately,
  // synchronously, in the same click handler. Attaching the statement as
  // an actual PDF file is a separate, explicit, optional action now
  // (handleAttachLedgerPdf below).
  const handleWhatsAppShare = () => {
    const knownPhone = supplier.phone ? formatSaudiPhone(supplier.phone).replace('+', '') : '';
    if (knownPhone) {
      proceedToWhatsApp(knownPhone);
      return;
    }
    setWhatsappModalOpen(true);
  };

  // The optional "attach as PDF too" step split out of handleWhatsAppShare
  // above -- tries the OS share sheet (text + file together) and falls
  // back to downloading the PDF so it's ready to attach manually. Never
  // blocks or precedes opening WhatsApp itself.
  const handleAttachLedgerPdf = async () => {
    const filename = t('procurement.ledger_pdf_filename', { name: supplier.name.replace(/\s+/g, '_') });
    await shareOrDownloadInvoicePDF('supplier-ledger-pdf-capture', filename, buildLedgerWhatsAppMessage());
  };

  return (
    <div className="space-y-6 font-sans text-right" dir={dir}>
      
      {/* Top action header for Ledger view */}
      <div className="flex flex-col main-720:flex-row justify-between items-start main-720:items-center gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-3 hover:bg-surface-muted text-content-muted hover:text-content rounded-2xl border border-border transition-all cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black text-content">{t('procurement.supplier_ledger_title', 'كشف حساب المورد والمستندات المتبادلة')}</h2>
              <span className="bg-surface-muted border border-border text-content-muted px-2.5 py-1 rounded-full text-sm font-black">{t('procurement.subsidiary_ledger', 'دفتر الأستاذ المساعد')}</span>
            </div>
            <p className="text-sm font-bold text-content-muted mt-0.5">{t('procurement.supplier_ledger_subtitle', 'مراجعة كاملة لجميع الديون والمشتريات وتواريخ الدفع في')} {supplier.name}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full main-720:w-auto">
          <button
            onClick={handleWhatsAppShare}
            className="flex-1 min-w-[160px] main-720:flex-none main-720:w-auto h-10 px-4 py-2 bg-success hover:bg-success/90 text-white rounded-xl text-sm font-black shadow-md shadow-success/10 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <MessageCircle size={16} />
            <span>{t('procurement.send_whatsapp_pdf', 'إرسال كشف الحساب عبر واتساب')}</span>
          </button>
          <button
            onClick={() => void handleAttachLedgerPdf()}
            className="flex-1 min-w-[140px] main-720:flex-none main-720:w-auto h-10 px-4 py-2 bg-surface border border-border text-content-muted hover:text-content rounded-xl text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Paperclip size={16} />
            <span>{t('procurement.attach_ledger_pdf', 'إرفاق كملف PDF أيضاً')}</span>
          </button>

          <button
            onClick={() => setIsVoucherOpen(true)}
            className="flex-1 min-w-[140px] main-720:flex-none main-720:w-auto h-10 px-4 py-2 bg-danger hover:bg-danger/90 text-white rounded-xl text-sm font-black shadow-md shadow-danger/10 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>{t('procurement.issue_payment_voucher', 'إصدار سند صرف (سداد)')}</span>
          </button>

          <button
            onClick={handlePrintA4}
            className="flex-1 min-w-[120px] main-720:flex-none main-720:w-auto h-10 px-4 py-2 bg-brand hover:bg-brand/90 text-white rounded-xl text-sm font-black shadow-md shadow-brand/10 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Printer size={16} />
            <span>{t('procurement.print_a4', 'طباعة كشف A4')}</span>
          </button>
        </div>
      </div>

      {/* Official A4 Printed Header Block (Visible ONLY during print) */}
      <div className="hidden print:block text-content border-b-2 border-content pb-6 mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-black">{tenantName}</h2>
            <p className="text-sm font-bold text-content-muted mt-1">{t('procurement.detailed_statement_partners', 'كشف حركـات الحساب التفصيلي للشركاء والموردين')}</p>
          </div>
          <div className="text-left font-mono text-sm text-content-muted">
            <p>{t('procurement.printed_on', 'Printed on')}: {dateTimeText(new Date())}</p>
            <p>System Ref: Seen-POS-Ledger</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 mt-6 pt-6 border-t border-border text-sm leading-relaxed">
          <div>
            <p className="font-extrabold text-content-muted uppercase mb-1">{t('procurement.supplier_details_query', 'تفاصيل المورد المستعلم عنه')}:</p>
            <p className="text-sm font-black text-content">{supplier.name}</p>
            {supplier.phone && <p className="font-semibold text-content-muted">{t('procurement.phone', 'هاتف')}: <span className="font-mono"><bdi dir="ltr">{supplier.phone}</bdi></span></p>}
            {supplier.taxNumber && <p className="font-semibold text-content-muted">{t('procurement.tax_number_lbl', 'الرقم الضريبي للمورد')}: <span className="font-mono">{supplier.taxNumber}</span></p>}
            {supplier.address && <p className="font-semibold text-content-muted">{t('procurement.address', 'العنوان')}: {supplier.address}</p>}
          </div>
          <div className="bg-surface-muted border border-border p-4 rounded-2xl flex flex-col justify-between items-end text-left h-full">
            <span className="font-black text-content-muted text-sm uppercase">{t('procurement.total_balance_due_desc', 'إجمالي الرصيد المستحق في الذمة')}:</span>
            <span className="text-2xl font-black text-danger font-mono mt-1 flex items-center gap-1">
              {ledgerBalance.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
            </span>
          </div>
        </div>
      </div>

      {/* Account Highlights Metrics Board */}
      <div className="grid grid-cols-1 main-720:grid-cols-4 gap-4 print:grid-cols-4 print:gap-3">
        
        {/* Metric Column 1 */}
        <div className="bg-surface border border-border p-5 rounded-3xl shadow-sm flex items-center justify-between">
          <div>
            <span className="text-sm font-black text-content-muted block uppercase mb-1">{t('procurement.total_purchases_credit', 'إجمالي المشتريات (دائن)')}</span>
            <span className="text-xl font-black text-content font-mono">
              <PriceDisplay amount={totals.purchases} />
            </span>
          </div>
          <div className="p-3 bg-[var(--seen-success-bg)] text-success rounded-2xl">
            <TrendingUp size={20} />
          </div>
        </div>

        {/* Metric Column 2 */}
        <div className="bg-surface border border-border p-5 rounded-3xl shadow-sm flex items-center justify-between">
          <div>
            <span className="text-sm font-black text-content-muted block uppercase mb-1">{t('procurement.total_payments_debit', 'إجمالي المدفوعات (مدين)')}</span>
            <span className="text-xl font-black text-danger font-mono">
              <PriceDisplay amount={totals.paid} />
            </span>
          </div>
          <div className="p-3 bg-[var(--seen-danger-bg)] text-danger rounded-2xl">
            <TrendingDown size={20} />
          </div>
        </div>

        <div className="bg-surface border border-border p-5 rounded-3xl shadow-sm">
          <span className="text-sm font-black text-content-muted block mb-1">{t('procurement.total_returns_label', 'إجمالي المرتجعات')}</span>
          <span className="text-xl font-black text-content font-mono">
            <PriceDisplay amount={totals.returned} />
          </span>
        </div>

        {/* Metric Column 3 */}
        <div className="bg-surface border border-border p-5 rounded-3xl shadow-sm flex items-center justify-between">
          <div>
            <span className="text-sm font-black text-content-muted block uppercase mb-1">{t('procurement.final_balance_due_supplier', 'الرصيد النهائي المستحق للمورد')}</span>
            <span className="text-2xl font-black text-content font-mono">
              <PriceDisplay amount={ledgerBalance} />
            </span>
            {ledgerBalance < 0 && <span className="block mt-1"><SupplierStatusBadge balance={ledgerBalance} compact /></span>}
          </div>
          <div className="p-3.5 bg-brand/10 text-brand rounded-2xl">
            <BookOpen size={22} className="stroke-[2.5]" />
          </div>
        </div>
      </div>

      {/* Filter and Date Selector Controls (Hidden during print) */}
      <div className="bg-surface border border-border p-5 rounded-3xl shadow-sm space-y-4 print:hidden">
        <div className="flex flex-col main-720:flex-row gap-3">
          
          <IconInput
            type="text"
            startIcon={Search}
            placeholder={t('procurement.search_ledger_placeholder', 'بحث برقم السند، الفاتورة أو الملاحظات...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            containerClassName="flex-1"
          />

          {/* Type drop down */}
          <SmartSelect
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as typeof typeFilter)}
            startIcon={Filter}
            className="w-full main-720:w-56 h-10 rounded-xl text-sm"
            options={[
              { value: 'all', label: t('procurement.filter_all_tx', 'كل الحركات المالية (دائن وملف)') },
              { value: 'purchase', label: t('procurement.filter_purchases', 'عمليات المشتريات (متأخرات في فواتير)') },
              { value: 'payment', label: t('procurement.filter_payments', 'سندات الصرف والمدفوعات') },
              { value: 'adjustment', label: t('procurement.filter_adjustments', 'تسويات الأرصدة والافتتاحي') },
            ]}
          />
        </div>

        {/* Date Filters row */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-border text-sm font-bold text-content-muted">
          <div className="min-w-[150px]">
            <DatePicker value={startDate} onChange={setStartDate} placeholder={t('procurement.filter_date_start', 'تصفية التاريخ:')} />
          </div>

          <div className="min-w-[150px]">
            <DatePicker value={endDate} onChange={setEndDate} placeholder={t('procurement.to_date', 'إلى تاريخ:')} />
          </div>

          {(startDate || endDate || searchTerm || typeFilter !== 'all') && (
            <button
              onClick={() => {
                setStartDate('');
                setEndDate('');
                setSearchTerm('');
                setTypeFilter('all');
              }}
              className="px-3 py-1.5 bg-surface-muted hover:bg-border text-content-muted rounded-lg transition-colors cursor-pointer mr-auto"
            >
              {t('procurement.reset_filters', 'إعادة تهيئة الفلاتر')}
            </button>
          )}
        </div>
      </div>

      {/* Main ledger chronological listing */}
      {loading ? (
        <div className="bg-surface border border-border p-12 text-center text-content-muted rounded-3xl shadow-sm flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-3 border-border border-t-brand rounded-full animate-spin" />
          <p className="text-sm font-bold">{t('procurement.loading_ledger', 'جاري تحميل حركات كشف الحساب والمستندات...')}</p>
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-3xl shadow-sm overflow-hidden print:border-none print:shadow-none">
          <div className="p-5 border-b border-border flex justify-between items-center print:hidden bg-surface-muted/50">
            <h3 className="font-black text-content text-sm">{t('procurement.matching_ledger_movements', 'بيانات حركة كشف الحساب المتوافقة')}</h3>
            <span className="text-sm font-mono font-bold text-content-muted">{t('procurement.total_records', 'مجموع القيود')}: {filteredTransactions.length} {t('procurement.financial_record', 'قيد مالي')}</span>
          </div>

          {/* Chronological list table (Desktop only) */}
          <div className="hidden main-720:block overflow-x-auto">
            <table className="w-full text-right border-collapse whitespace-nowrap text-sm">
              <thead>
                <tr className="bg-surface-muted/60 text-sm font-black text-content-muted uppercase border-b border-border/50 print:bg-surface-muted">
                  <th className="p-4 text-right">{t('procurement.date_time', 'التاريخ / الوقت')}</th>
                  <th className="p-4 text-right">{t('procurement.reference_doc', 'المرجع / السند')}</th>
                  <th className="p-4 text-right">{t('procurement.doc_description', 'أطراف ووصف العمليات المستندية')}</th>
                  <th className="p-4 text-center">{t('procurement.payments_debit', 'المدفوعات (مدين)')}</th>
                  <th className="p-4 text-center">{t('procurement.liabilities_credit', 'المطلوبات (دائن)')}</th>
                  <th className="p-4 bg-surface-muted/80 text-content border-r border-border/50 font-black text-center print:bg-surface-muted">{t('procurement.balance_due', 'الرصيد المستحق (الذمة)')}</th>
                  <th className="p-4 text-center print:hidden">{t('procurement.print_action', 'طباعة')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTransactions.map((tx, idx) => {
                  const txDate = new Date(tx.date);
                  const isDebitPayment = tx.debit > 0;

                  return (
                    <tr key={tx.id} className="hover:bg-surface-muted/40 transition-colors">
                      <td className="p-4 text-content-muted font-medium">
                        <div>{txDate.toLocaleDateString(localeOf())}</div>
                        <div className="text-sm text-content-muted font-mono mt-0.5">{txDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
                      </td>
                      <td className="p-4 font-mono font-black text-content uppercase">
                        <span className={cn(
                          "px-2 py-1 rounded-md text-sm",
                          tx.type === 'payment' ? "bg-[var(--seen-danger-bg)] text-danger border border-danger/20" :
                          tx.type === 'purchase' ? "bg-surface-muted text-content-muted border border-border" :
                          "bg-[var(--seen-warning-bg)] text-warning border border-warning/20"
                        )}>
                          {tx.reference_number}
                        </span>
                      </td>
                      <td className="p-4 font-semibold text-content max-w-sm truncate whitespace-normal leading-relaxed">
                        {tx.notes}
                      </td>
                      
                      {/* Debit Column (Madin) */}
                      <td className="p-4 text-center font-mono font-black text-danger">
                        {tx.debit > 0 ? (
                          <span className="flex items-center justify-center gap-1">
                            <span>-</span>
                            <span>{tx.debit.toFixed(2)}</span>
                          </span>
                        ) : '—'}
                      </td>

                      {/* Credit Column (Dain) */}
                      <td className="p-4 text-center font-mono font-black text-content">
                        {tx.credit > 0 ? (
                          <span className="flex items-center justify-center gap-1">
                            <span>+</span>
                            <span>{tx.credit.toFixed(2)}</span>
                          </span>
                        ) : '—'}
                      </td>

                      {/* Running Balance Column */}
                      <td className="p-4 bg-surface-muted/50 font-mono font-black text-center text-content border-r border-border/50 text-sm print:bg-surface-muted">
                        <div className="flex items-center justify-center gap-1">
                          <span>{tx.running_balance.toFixed(2)}</span>
                          <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
                        </div>
                      </td>
                      <td className="p-4 text-center print:hidden">
                        <button
                          onClick={() => void handlePrintTransaction(tx)}
                          aria-label={t('procurement.print_action', 'طباعة')}
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-content-muted hover:text-brand hover:bg-brand/10 rounded-lg transition-colors cursor-pointer"
                        >
                          <Printer size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-12 text-center text-content-muted font-bold bg-surface">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <AlertCircle className="opacity-25" size={40} />
                        <p className="text-sm text-content-muted">{t('procurement.no_financial_movements', 'لا توجد حركات مالية مطابقة للقيد المستعلم عنه حالياً')}</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout (Mobile only) */}
          <div className="block main-720:hidden divide-y divide-border print:hidden">
            {filteredTransactions.map((tx) => {
              const txDate = new Date(tx.date);
              
              return (
                <div key={tx.id} className="p-4 space-y-3 bg-surface hover:bg-surface-muted/30 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <DateTimeDisplay date={txDate} showTime={true} size="xs" />
                    <span className={cn(
                      "px-2 py-0.5 rounded-md text-sm font-mono font-bold uppercase",
                      tx.type === 'payment' ? "bg-[var(--seen-danger-bg)] text-danger border border-danger/20" :
                      tx.type === 'purchase' ? "bg-surface-muted text-content-muted border border-border" :
                      "bg-[var(--seen-warning-bg)] text-warning border border-warning/20"
                    )}>
                      {tx.reference_number}
                    </span>
                  </div>

                  <p className="text-sm text-content font-semibold leading-relaxed">
                    {tx.notes}
                  </p>

                  <div className="grid grid-cols-3 gap-2 bg-surface-muted/50 p-2.5 rounded-xl text-center">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm text-content-muted font-bold">{t('procurement.paid_debit', 'المدفوع (مدين)')}</span>
                      <span className="font-mono font-bold text-sm text-danger">
                        {tx.debit > 0 ? `-${tx.debit.toFixed(2)}` : '—'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 border-r border-border">
                      <span className="text-sm text-content-muted font-bold">{t('procurement.due_credit', 'المطلوب (دائن)')}</span>
                      <span className="font-mono font-bold text-sm text-content">
                        {tx.credit > 0 ? `+${tx.credit.toFixed(2)}` : '—'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 border-r border-border">
                      <span className="text-sm text-content-muted font-bold">{t('procurement.balance_due', 'الرصيد المستحق')}</span>
                      <span className="font-mono font-black text-sm text-content flex items-center gap-1">
                        {tx.running_balance.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => void handlePrintTransaction(tx)}
                    className="w-full min-h-[40px] flex items-center justify-center gap-1.5 text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-colors cursor-pointer text-sm font-bold border border-border"
                  >
                    <Printer size={14} />
                    <span>{t('procurement.print_action', 'طباعة')}</span>
                  </button>
                </div>
              );
            })}

            {filteredTransactions.length === 0 && (
              <div className="p-8 text-center text-content-muted font-bold text-sm">
                {t('procurement.no_financial_movements', 'لا توجد حركات مالية مطابقة للقيد المستعلم عنه حالياً')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Payment Voucher trigger */}
      {isVoucherOpen && (
        <PaymentVoucherModal
          supplier={supplier}
          tenantId={tenantId}
          tenantName={tenantName}
          onClose={() => setIsVoucherOpen(false)}
          onSuccess={handleVoucherSuccess}
        />
      )}

      {/* WhatsApp Modal Dialog with instructions */}
      {whatsappModalOpen && (
        <WhatsAppPhoneModal
          onClose={() => setWhatsappModalOpen(false)}
          onConfirm={proceedToWhatsApp}
          defaultPhone={supplier.phone}
          title={t('procurement.whatsapp_modal_title', 'إرسال كشف الحساب عبر واتساب')}
          description={t('procurement.whatsapp_modal_desc', 'أدخل رقم جوال المورد لفتح واتساب مع كشف الحساب جاهزاً للإرسال.')}
        />
      )}

      {/* Hidden container specifically styled for PDF captures */}
      <div 
        className="absolute left-[-9999px] top-[-9999px] w-[800px] bg-surface p-8 space-y-6 text-right" 
        dir={dir}
        id="supplier-ledger-pdf-capture"
      >
        {/* Headings */}
        <div className="border-b-2 border-content pb-6">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-2xl font-black text-content">{tenantName}</h2>
              <p className="text-sm font-bold text-content-muted mt-1">{t('procurement.detailed_statement_partners')}</p>
            </div>
            <div className="text-left font-mono text-sm text-content-muted">
              <p>{t('procurement.extraction_date')}: {dateTimeText(new Date())}</p>
              <p>{t('procurement.system_label')}: Seen-POS</p>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4 mt-6 pt-4 border-t border-border text-sm">
            <div>
              <p className="font-extrabold text-content-muted uppercase mb-1">{t('procurement.supplier_details')}:</p>
              <p className="text-sm font-black text-content">{supplier.name}</p>
              {supplier.phone && <p className="font-semibold text-content-muted">{t('procurement.phone')}: <span className="font-mono"><bdi dir="ltr">{supplier.phone}</bdi></span></p>}
              {supplier.taxNumber && <p className="font-semibold text-content-muted">{t('procurement.tax_number_lbl')}: <span className="font-mono">{supplier.taxNumber}</span></p>}
              {supplier.address && <p className="font-semibold text-content-muted">{t('procurement.address')}: {supplier.address}</p>}
            </div>
            <div className="bg-surface-muted p-4 rounded-2xl flex flex-col justify-between items-end text-left h-full border border-border">
              <span className="font-black text-content-muted text-sm uppercase">{t('procurement.total_balance_due_desc')}:</span>
              <span className="text-2xl font-black text-danger font-mono mt-1 flex items-center gap-1">
                {ledgerBalance.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
              </span>
            </div>
          </div>
        </div>

        {/* Accounting aggregates */}
        <div className="grid grid-cols-4 gap-3">
          <div className="bg-surface-muted p-3 rounded-xl border border-border">
            <span className="text-sm font-black text-content-muted block mb-1">{t('procurement.total_purchases_credit')}</span>
            <span className="text-sm font-black text-content font-mono flex items-center gap-1">
              {totals.purchases.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
            </span>
          </div>
          <div className="bg-surface-muted p-3 rounded-xl border border-border">
            <span className="text-sm font-black text-content-muted block mb-1">{t('procurement.total_payments_debit')}</span>
            <span className="text-sm font-black text-danger font-mono flex items-center gap-1">
              {totals.paid.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
            </span>
          </div>
          <div className="bg-surface-muted p-3 rounded-xl border border-border">
            <span className="text-sm font-black text-content-muted block mb-1">{t('procurement.total_returns_label', 'إجمالي المرتجعات')}</span>
            <span className="text-sm font-black text-content font-mono flex items-center gap-1">
              {totals.returned.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
            </span>
          </div>
          <div className="bg-brand/10 p-3 rounded-xl border border-brand/20">
            <span className="text-sm font-black text-brand block mb-1">{t('procurement.final_balance_due_supplier')}</span>
            <span className="text-sm font-black text-content font-mono flex items-center gap-1">
              {ledgerBalance.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
            </span>
          </div>
        </div>

        {/* Transactions */}
        <div className="border border-border rounded-2xl overflow-hidden mt-4">
          <table className="w-full text-right border-collapse text-sm whitespace-nowrap">
            <thead>
              <tr className="bg-surface-muted/80 text-sm font-black text-content-muted uppercase border-b border-border">
                <th className="p-3 text-right">{t('common.date')}</th>
                <th className="p-3 text-right">{t('procurement.reference')}</th>
                <th className="p-3 text-right">{t('procurement.description_statement')}</th>
                <th className="p-3 text-center">{t('procurement.payments_debit')}</th>
                <th className="p-3 text-center">{t('procurement.liabilities_credit')}</th>
                <th className="p-3 text-center bg-surface-muted border-r border-border text-content font-black">{t('procurement.due_balance_label')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredTransactions.map((tx) => {
                const txDate = new Date(tx.date);
                return (
                  <tr key={tx.id} className="bg-surface">
                    <td className="p-3 text-content-muted font-medium">
                      {txDate.toLocaleDateString(locale)}
                    </td>
                    <td className="p-3 font-mono font-black text-content">
                      {tx.reference_number}
                    </td>
                    <td className="p-3 font-semibold text-content whitespace-normal leading-relaxed max-w-xs text-sm">
                      {tx.notes}
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-danger">
                      {tx.debit > 0 ? `-${tx.debit.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-content">
                      {tx.credit > 0 ? `+${tx.credit.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-3 bg-surface-muted/50 font-mono font-black text-center text-content border-r border-border flex items-center justify-center gap-1">
                      {tx.running_balance.toFixed(2)} <CurrencySymbol className="h-[1.1em] w-auto inline-block" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        
        <div className="text-sm text-content-muted font-bold text-center mt-6 pt-4 border-t border-border">
          {t('procurement.ledger_footer_note')}
        </div>
      </div>
    </div>
  );
}
