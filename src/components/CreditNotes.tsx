import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase/client';
import { handleFirestoreError, OperationType, getFriendlyErrorMessage } from '../lib/appErrors';
import { Tenant, TaxInvoice, CreditNote } from '../types';
import { decodeInvoiceExtendedNotes } from '../utils/b2bHelper';
import { ratePercent } from '../utils/vatReport';
import { logEmployeeAction } from '../services/employeeAuditService';
import { PriceDisplay } from './PriceDisplay';
import { IconInput } from './ui/IconInput';
import { FileText, ArrowDownLeft, Search, Eye, X, CheckCircle2, ShieldAlert } from 'lucide-react';
import { submitZatcaCreditNote } from '../utils/zatcaSubmit';
import { cn } from '../lib/utils';
import { NumberField } from './ui/NumberField';
import { useStaff } from '../contexts/StaffContext';
import { useToast } from '../contexts/ToastContext';
import { useTranslation } from 'react-i18next';
import DateTimeDisplay from './DateTimeDisplay';
import { isRtlLang } from '../lib/direction';
import { taxRatePercent } from '../shared/taxRate';
import { customerDisplayName } from '../utils/fixedNames';

// seen-ai-assistant-zatca-cr-task.md, ZATCA #1 -- 'not_applicable' (no
// production CSID yet, true for every tenant today) renders as neutral/
// muted rather than an error state, since it's the expected default, not a
// failure.
function ZatcaStatusBadge({ status }: { status?: CreditNote['zatcaStatus'] }) {
  const { t } = useTranslation();
  const styles: Record<string, string> = {
    cleared: 'bg-[var(--seen-success-bg)] text-success',
    reported: 'bg-[var(--seen-success-bg)] text-success',
    pending: 'bg-[var(--seen-warning-bg)] text-warning',
    rejected: 'bg-[var(--seen-danger-bg)] text-danger',
    not_applicable: 'bg-surface-muted text-content-muted', no_trn: 'bg-surface-muted text-content-muted',
  };
  const labels: Record<string, string> = {
    cleared: t('credit_notes.zatca_cleared', 'مخلَّصة'),
    reported: t('credit_notes.zatca_reported', 'مُبلَّغة'),
    pending: t('credit_notes.zatca_pending', 'جاري الإرسال'),
    rejected: t('credit_notes.zatca_rejected', 'مرفوضة'),
    not_applicable: t('credit_notes.zatca_not_applicable', 'غير مرتبطة بزاتكا'), no_trn: t('credit_notes.zatca_no_trn', 'بدون رقم ضريبي'), // no_trn: Q4, never sent
  };
  const key = status || 'not_applicable';
  return (
    <span className={cn('inline-block px-2 py-1 rounded-lg text-sm font-bold', styles[key])}>
      {labels[key]}
    </span>
  );
}

export default function CreditNotes({ tenantId }: { tenantId: string }) {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);

  const [invoices, setInvoices] = useState<TaxInvoice[]>([]);
  const [creditNotes, setCreditNotes] = useState<CreditNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInvoice, setSearchInvoice] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<TaxInvoice | null>(null);
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { currentStaff } = useStaff();
  const { error: toastError, success: toastSuccess, handleError } = useToast();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: invoicesData, error: invError } = await supabase
          .from('tax_invoices')
          .select('*')
          .eq('tenant_id', tenantId);
        
        if (invError) throw invError;
        
        setInvoices((invoicesData || []).map(data => {
          const extNotes = decodeInvoiceExtendedNotes(data.notes);
          return {
            id: data.id,
            invoiceNumber: data.invoice_number,
            orderId: data.order_id,
            tenantId: data.tenant_id,
            customerId: data.customer_id,
            customerName: data.customer_name,
            items: extNotes.items || data.items || [],
            subTotal: data.subtotal,
            // tax_invoices.tax_rate holds both 15 and 0.15 (create_pos_sale
            // stores a fraction): read as a percentage, 15 when missing.
            taxRate: ratePercent(data.tax_rate) ?? 15,
            taxAmount: data.tax_amount,
            totalAmount: data.total_amount,
            isB2B: extNotes.is_b2b !== undefined ? extNotes.is_b2b : (data.is_b2b || data.invoice_type === 'standard_b2b' || !!data.vat_number),
            b2bCompanyName: extNotes.b2b_company_name || data.customer_name,
            b2bTRN: data.vat_number,
            qrCodeBase64: data.zatca_qr || data.qr_payload, // P2.5: the Phase 2 QR once signed
            issuedAt: data.issued_at,
            createdBy: extNotes.created_by || data.created_by || 'System',
            status: data.status === 'issued' ? 'valid' : 'cancelled'
          } as TaxInvoice;
        }));
        
        const invoiceMap = new Map((invoicesData || []).map(inv => [inv.id, inv.invoice_number]));
        // Number(...) || 15 كان يستبدل 0% (فاتورة معفاة/بلا ضريبة، قيمة
        // حقيقية) بـ15% خطأً لأن 0 قيمة falsy في JS. الفحص هنا يميّز بين
        // "القيمة 0 فعلياً" و"القيمة غير موجودة أصلاً" (null/undefined)،
        // اللذين ينتجان كلاهما 0 عبر Number() المجرَّدة.
        const invoiceTaxRateMap = new Map((invoicesData || []).map(inv => {
          // 0 is a real rate (exempt); missing (an old row) means 15. The one
          // reader of a stored rate: src/shared/taxRate.ts (P1.2).
          const rate = taxRatePercent(inv.tax_rate) ?? 15;
          return [inv.id, rate];
        }));
        
        const { data: notesData, error: notesError } = await supabase
          .from('sales_returns')
          .select('*')
          .eq('tenant_id', tenantId);

        if (notesError) throw notesError;

        const formattedNotes = (notesData || []).map(d => {
          const invNumber = invoiceMap.get(d.invoice_id) || 'N/A';
          const invTaxRate = invoiceTaxRateMap.get(d.invoice_id) ?? 15;
          return {
            id: d.id,
            creditNoteNumber: d.return_number,
            originalInvoiceId: d.invoice_id,
            invoiceNumber: invNumber,
            tenantId: d.tenant_id,
            reason: d.reason || '',
            refundedAmount: Number(d.refunded_amount),
            refundedTax: d.refunded_amount ? (Number(d.refunded_amount) - (Number(d.refunded_amount) / (1 + (invTaxRate / 100)))) : 0,
            issuedAt: d.returned_at || d.created_at || new Date().toISOString(),
            createdBy: 'System',
            zatcaStatus: d.zatca_status || 'not_applicable',
          } as CreditNote;
        });

        formattedNotes.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
        setCreditNotes(formattedNotes);
        
      } catch (error) {
        handleFirestoreError(error as any, OperationType.LIST, 'credit_notes');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [tenantId]);

  const handleIssueCreditNote = async () => {
    if (!selectedInvoice) return;
    if (!reason.trim()) {
      toastError(t('credit_notes.reason_required', 'يجب إدخال سبب المرتجع'));
      return;
    }
    if (refundAmount <= 0 || refundAmount > selectedInvoice.totalAmount) {
      toastError(t('credit_notes.invalid_amount', 'المبلغ المسترجع غير صحيح'));
      return;
    }
    // فحص أولي في العميل لتجربة استخدام أفضل فقط -- المرجع الحقيقي هو
    // trigger check_sales_return_total على مستوى القاعدة (يمنع السباق فعلياً).
    const priorRefunded = creditNotes
      .filter(cn => cn.originalInvoiceId === selectedInvoice.id)
      .reduce((sum, cn) => sum + Number(cn.refundedAmount || 0), 0);
    if (priorRefunded + refundAmount > selectedInvoice.totalAmount) {
      toastError(t('credit_notes.exceeds_invoice_total', 'مجموع الإشعارات الدائنة لهذه الفاتورة سيتجاوز إجماليها الأصلي'));
      return;
    }

    setIsSubmitting(true);
    try {
      const refundTax = refundAmount - (refundAmount / (1 + (selectedInvoice.taxRate / 100)));

      // seen-status-fix-regressions-task.md item 8: issue_credit_note
      // (SECURITY DEFINER) replaces a direct sales_returns insert that any
      // staff member could perform with no role check and no idempotency
      // -- same role gate (owner/admin/manager) and operation_id dedup
      // every other money-writing RPC in this codebase already has.
      // trg_check_sales_return_total still enforces the per-invoice cap
      // server-side regardless of caller.
      const { data: result, error: noteError } = await supabase.rpc('issue_credit_note', {
        p_operation_id: globalThis.crypto.randomUUID(),
        p_invoice_id: selectedInvoice.id,
        p_amount: refundAmount,
        p_reason: reason,
        p_refund_method: 'cash',
      });

      if (noteError) {
        if ((noteError as any).code === '23514') {
          toastError(t('credit_notes.exceeds_invoice_total', 'مجموع الإشعارات الدائنة لهذه الفاتورة سيتجاوز إجماليها الأصلي'));
          setIsSubmitting(false);
          return;
        }
        throw noteError;
      }
      const returnId = result.return_id as string;
      const cnNumber = result.return_number as string;

      await logEmployeeAction(
        tenantId,
        currentStaff?.id || 'system',
        currentStaff?.name || 'System',
        'create_credit_note',
        `إصدار إشعار دائن رقم ${cnNumber} للفاتورة ${selectedInvoice.invoiceNumber}`
      );

      toastSuccess(t('credit_notes.success_issued', 'تم إصدار الإشعار الدائن بنجاح'));

      // Update local state -- issue_credit_note only returns the minimal
      // {return_id, return_number, refunded_amount}, not a full row, so
      // the rest is built from what's already known locally.
      setCreditNotes(prev => [{
        id: returnId,
        creditNoteNumber: cnNumber,
        originalInvoiceId: selectedInvoice.id,
        invoiceNumber: selectedInvoice.invoiceNumber,
        tenantId,
        reason,
        refundedAmount: refundAmount,
        refundedTax: refundTax,
        issuedAt: new Date().toISOString(),
        createdBy: currentStaff?.name || 'System',
        zatcaStatus: 'not_applicable',
      } as CreditNote, ...prev]);

      // Fire-and-forget, بنفس نمط submitZatcaInvoice بعد بيع POS -- لا يوقف
      // نجاح إصدار الإشعار محلياً، فقط يحدِّث الشارة لاحقاً بالنتيجة
      // الحقيقية (no-op 'not_applicable' لأي مستأجر بلا Production CSID بعد).
      void submitZatcaCreditNote(returnId).then((zatcaResult) => {
        setCreditNotes(prev => prev.map(cn => cn.id === returnId ? { ...cn, zatcaStatus: zatcaResult.status as CreditNote['zatcaStatus'] } : cn));
      });

      setSelectedInvoice(null);
      setReason('');
      setRefundAmount(0);
      setSearchInvoice('');
    } catch (error) {
      handleError(error, t('credit_notes.error_issued', 'خطأ أثناء إصدار الإشعار'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredInvoices = invoices.filter(inv => 
    inv.invoiceNumber.toLowerCase().includes(searchInvoice.toLowerCase())
  );

  return (
    <div className="p-4 main-640:p-6 font-sans bg-surface" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="mb-4 main-720:mb-6 flex justify-between items-center bg-surface p-4 main-720:p-6 rounded-2xl shadow-sm border border-border">
        <div>
          <h2 className="text-xl font-black text-content flex items-center gap-2">
            <ArrowDownLeft className="text-brand" />
            {t('credit_notes.title', 'الإشعارات الدائنة والصادرة')}
          </h2>
          <p className="text-sm font-bold text-content-muted mt-1">{t('credit_notes.records_desc', 'إصدار وإدارة الإشعارات الدائنة للمرتجعات (Credit Notes)')}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 main-900:grid-cols-3 gap-6 mb-8">
        <div className="main-900:col-span-1 bg-surface p-4 main-640:p-6 rounded-2xl main-720:rounded-3xl border border-border shadow-sm flex flex-col">
          <h3 className="text-lg font-black text-content mb-4 flex items-center gap-2">
            <ShieldAlert className="text-warning" />
            {t('credit_notes.issue_new', 'إصدار إشعار جديد')}
          </h3>
          
          {!selectedInvoice ? (
            <div className="flex-1 space-y-4">
              <IconInput
                type="text"
                startIcon={Search}
                placeholder={t('credit_notes.search_invoice_placeholder', 'ابحث برقم الفاتورة الأصلية...')}
                value={searchInvoice}
                onChange={(e) => setSearchInvoice(e.target.value)}
                className="font-mono"
              />
              
              {searchInvoice && (
                <div className="border border-border rounded-xl max-h-64 overflow-y-auto divide-y divide-border">
                  {filteredInvoices.slice(0, 5).map(inv => (
                    <button
                      key={inv.id}
                      onClick={() => {
                        setSelectedInvoice(inv);
                        setRefundAmount(inv.totalAmount);
                      }}
                      className="w-full text-right p-3 hover:bg-brand/5 transition-colors flex justify-between items-center cursor-pointer"
                    >
                      <div>
                        <p className="font-mono font-bold text-sm text-content">{inv.invoiceNumber}</p>
                        <p className="text-sm text-content-muted">{customerDisplayName(inv.customerName, t)}</p>
                      </div>
                      <span className="font-black text-brand text-sm"><PriceDisplay amount={inv.totalAmount} /></span>
                    </button>
                  ))}
                  {filteredInvoices.length === 0 && (
                    <div className="p-4 text-center text-content-muted text-sm">{t('credit_notes.invoice_not_found', 'لا توجد فاتورة بهذا الرقم')}</div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 space-y-4 border border-brand/20 bg-brand/5 p-5 rounded-2xl relative">
              <button 
                onClick={() => setSelectedInvoice(null)} 
                className="absolute top-4 left-4 p-1 hover:bg-brand/10 text-brand rounded-full transition-colors cursor-pointer text-left"
                title={t('credit_notes.cancel_selection', 'إلغاء التحديد')}
              >
                <X size={16} />
              </button>
              
              <div>
                <p className="text-sm font-bold text-brand uppercase mb-1">{t('credit_notes.selected_invoice', 'الفاتورة المحددة')}</p>
                <p className="font-mono font-black text-xl">{selectedInvoice.invoiceNumber}</p>
              </div>
              
              <div>
                <p className="text-sm font-bold text-content-muted mb-1">{t('tax_invoices.customer', 'العميل')}</p>
                <p className="font-bold text-content">{selectedInvoice.customerName}</p>
              </div>
              
              <div className="pt-4 border-t border-brand/10">
                <label className="text-sm font-bold text-content block mb-2">{t('credit_notes.refund_amount', 'المبلغ المسترجع')}</label>
                <NumberField
                  kind="money"
                  aria-label={t('credit_notes.refund_amount', 'المبلغ المسترجع')}
                  value={refundAmount}
                  onValueChange={(n) => setRefundAmount(n ?? 0)}
                  className="w-full bg-surface border border-border rounded-xl p-3 focus:ring-2 focus:ring-brand font-bold text-lg text-content"
                />
                <p className="text-sm text-content-muted mt-1">{t('credit_notes.max_limit', 'الحد الأقصى')}: <PriceDisplay amount={selectedInvoice.totalAmount} /></p>
              </div>
              
              <div>
                <label className="text-sm font-bold text-content block mb-2">{t('credit_notes.refund_reason', 'سبب الإرجاع')}</label>
                <textarea 
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full bg-surface border border-border rounded-xl p-3 focus:ring-2 focus:ring-brand text-content"
                  rows={2}
                  placeholder={t('credit_notes.reason_placeholder', 'حدث خطأ في المقاس، رغبة العميل...')}
                />
              </div>

              <button
                onClick={handleIssueCreditNote}
                disabled={isSubmitting || !reason || refundAmount <= 0}
                className="w-full py-3 bg-danger text-white rounded-xl font-bold hover:bg-danger/90 transition-all disabled:opacity-50 mt-4 flex justify-center gap-2 items-center cursor-pointer"
              >
                {isSubmitting ? t('credit_notes.submitting', 'جاري الإصدار...') : (
                  <>
                    <CheckCircle2 size={20} />
                    {t('credit_notes.issue_btn', 'إصدار إشعار دائن')}
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <div className="main-900:col-span-2 bg-surface rounded-2xl border border-border overflow-hidden shadow-sm">
          <div className="p-5 border-b border-border bg-surface-muted">
            <h3 className="font-black text-content">{t('credit_notes.records_title', 'سجل الإشعارات الدائنة')}</h3>
          </div>
          {loading ? (
             <div className="flex items-center justify-center h-64">
               <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand"></div>
             </div>
          ) : (
            <div className="overflow-x-auto whitespace-nowrap scrollbar-hide">
              <table className="w-full text-right min-w-max">
                <thead className="bg-surface border-b border-border text-content-muted text-sm uppercase font-black">
                  <tr>
                    <th className="p-4">{t('credit_notes.credit_note_no', 'رقم الإشعار')}</th>
                    <th className="p-4">{t('credit_notes.original_invoice_no', 'رقم الفاتورة الأصلية')}</th>
                    <th className="p-4">{t('credit_notes.date', 'التاريخ')}</th>
                    <th className="p-4">{t('credit_notes.reason', 'السبب')}</th>
                    <th className="p-4">{t('credit_notes.refunded_amt', 'المبلغ المسترجع')}</th>
                    <th className="p-4">{t('credit_notes.zatca_status', 'حالة زاتكا')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-muted text-sm font-medium">
                  {creditNotes.map((note) => (
                    <tr key={note.id} className="hover:bg-danger/5 transition-colors">
                      <td className="p-4">
                        <span className="font-mono font-bold text-danger bg-[var(--seen-danger-bg)] px-2 py-1 rounded-lg">
                          {note.creditNoteNumber}
                        </span>
                      </td>
                      <td className="p-4 font-mono text-content-muted">{note.invoiceNumber}</td>
                      <td className="p-4 text-content-muted font-bold">
                        <DateTimeDisplay date={note.issuedAt} showTime={true} />
                      </td>
                      <td className="p-4 text-content truncate max-w-[200px]" title={note.reason}>{note.reason}</td>
                      <td className="p-4 font-black text-content"><PriceDisplay amount={note.refundedAmount} /></td>
                      <td className="p-4">
                        <ZatcaStatusBadge status={note.zatcaStatus} />
                      </td>
                    </tr>
                  ))}
                  {creditNotes.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-content-muted font-bold">{t('credit_notes.no_credit_notes', 'لا يوجد إشعارات دائنة مصدرة')}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
