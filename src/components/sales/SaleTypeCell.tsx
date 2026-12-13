import { useState } from 'react';
import type { TFunction } from 'i18next';
import { FileText, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useStaff } from '../../contexts/StaffContext';
import { useToast } from '../../contexts/ToastContext';
import { usePermissions } from '../../hooks/usePermissions';
import { issueTaxInvoiceForOrder } from '../../services/taxInvoiceService';
import { payState } from '../../utils/paymentStatus';
import { SaleTypeLabel } from '../salesRecordLabels';

type Row = { id: string; orderNumber?: number | string; invoiceNumber?: string; isB2B?: boolean; status?: string; totalAmount?: number; paidAmount?: number };

/** Who may issue a late invoice: the same as issue_tax_invoice_for_order asks (invoices.view and reports.tax). Read once for the list. */
export function useCanIssueInvoices(): boolean {
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  return hasPermission('invoices.view') && hasPermission('reports.tax');
}

/** An order paid in full, not cancelled, with no invoice yet. */
export function needsInvoice(order: Row): boolean {
  return !order.invoiceNumber && order.status !== 'cancelled'
    && payState(Number(order.totalAmount) || 0, Number(order.paidAmount) || 0) === 'paid';
}

/**
 * The invoice list's type cell (moved from SalesRecord.tsx), with «إصدار فاتورة» on a
 * «طلب بدون فاتورة» paid in full (seen-full-live-test-2026-12-13-task.md, م4, ق2): #163 to #165
 * were paid and delivered before tax was turned on, and nothing issued their invoice. It calls the
 * late invoice's own function (issue_tax_invoice_for_order); nothing is issued by itself.
 */
export function SaleTypeCell({ order, t, canIssue, onIssued, compact = false }: { order: Row; t: TFunction; canIssue: boolean; onIssued: () => void; compact?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const issue = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setBusy(true);
    const res = await issueTaxInvoiceForOrder(order.id);
    setBusy(false);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(t('sales_record.invoice_issued'));
    onIssued();
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={cn(compact ? 'px-2 py-0.5 rounded' : 'px-2 py-1 rounded-lg', 'text-sm font-black whitespace-nowrap',
        order.isB2B ? 'bg-brand/10 text-brand' : 'bg-surface-muted text-content-muted')}>
        <SaleTypeLabel order={order} t={t} />
      </span>
      {canIssue && needsInvoice(order) && (
        <button type="button" onClick={issue} disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg border border-brand/30 px-2 py-1 text-sm font-bold text-brand hover:bg-brand/5 disabled:opacity-60">
          {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <FileText size={14} aria-hidden="true" />}
          {t('sales_record.issue_invoice')}
        </button>
      )}
    </span>
  );
}
