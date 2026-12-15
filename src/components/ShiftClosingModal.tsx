import React, { useState, useEffect } from 'react';
import { parseShiftCashBalance, previewCashLines, type ShiftCashBalance } from '../utils/shiftCash';
import { motion } from 'motion/react';
import { X, Calculator, AlertTriangle, CheckCircle2, FileText, Printer } from 'lucide-react';
import { supabase } from '../lib/supabase/client';
import { handleError, OperationType } from '../lib/appErrors';
import { Shift, Order, ShiftTotals } from '../types';
import { cn } from '../lib/utils';
import { NumberField } from './ui/NumberField';
import { PriceDisplay } from './PriceDisplay';
import { SignedAmount } from './SignedAmount';
import ZReport from './ZReport';
import { useTranslation } from 'react-i18next';
import { isRtlLang } from '../lib/direction';
import { useToast } from '../contexts/ToastContext';
import { useStaff } from '../contexts/StaffContext';
import { getUnsyncedCountForShift } from '../lib/offline/outbox';

interface ShiftClosingModalProps {
  shift: Shift;
  tenantId: string;
  onClose: () => void;
  onClosed: () => void;
}

export default function ShiftClosingModal({ shift, tenantId, onClose, onClosed }: ShiftClosingModalProps) {
  const { t, i18n } = useTranslation();
  const { error: toastError } = useToast();
  const { currentStaff } = useStaff();
  const isRtl = isRtlLang(i18n.language);
  const canCloseThisShift = currentStaff?.id === shift.staffId || currentStaff?.role === 'owner' || currentStaff?.role === 'admin';

  const [actualCash, setActualCash] = useState('');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [closedShiftData, setClosedShiftData] = useState<Shift | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const [totals, setTotals] = useState<ShiftTotals>({
    cash: 0,
    card: 0,
    bank_transfer: 0,
    credit: 0,
    cashReturns: 0,
    totalReturns: 0,
    returnCount: 0,
    expenses: 0,
    totalDeposits: 0,
    taxes: 0,
    totalSales: 0,
    grossSales: 0,
    discounts: 0
  });

  // مستخرَجة من useEffect لتُستدعى مجدداً قبل الكتابة الفعلية عند الإغلاق
  // (handleSubmit) -- كانت totals تُحسَب مرة واحدة فقط عند فتح النافذة، فأي
  // بيعة تتم أثناء بقاء نافذة الإغلاق مفتوحة (وردية مشتركة، أو الكاشير أخذ
  // وقته قبل الضغط على تأكيد) تُستبعَد بصمت من إجمالي الوردية المُغلَقة.
  const [serverCash, setServerCash] = useState<ShiftCashBalance | null>(null);

  const fetchShiftData = async (): Promise<ShiftTotals> => {
      try {
        const { data: orders, error } = await supabase
          .from('orders')
          .select('*')
          .eq('tenant_id', tenantId)
          .eq('shift_id', shift.id);

        if (error) throw error;

        let cash = 0;
        let card = 0;
        let bank_transfer = 0;
        let credit = 0;
        let cashReturns = 0;
        let totalReturns = 0;
        let returnCount = 0;
        let taxes = 0;
        let totalSales = 0;
        let grossSales = 0;
        const discounts = 0;
        let orderCount = 0;
        let itemsSoldCount = 0;
        const productMap = new Map<string, { name: string; quantity: number; total: number }>();

        (orders || []).forEach(order => {
          if (order.status === 'cancelled') {
            totalReturns += (order.total_amount || 0);
            returnCount++;
            if (order.payment_method === 'cash') cashReturns += (order.paid_amount || 0);
          } else {
            totalSales += (order.total_amount || 0);
            grossSales += (order.total_amount || 0);
            taxes += (order.tax_amount || 0);

            if (order.payment_method === 'cash') cash += (order.paid_amount || 0);
            else if (order.payment_method === 'network') card += (order.paid_amount || 0);
            else if (order.payment_method === 'bank_transfer') bank_transfer += (order.paid_amount || 0);
            else credit += (order.paid_amount || 0);

            orderCount++;
            (order.items || []).forEach((item: any) => {
              const qty = Number(item.quantity || 0);
              itemsSoldCount += qty;
              const key = item.type === 'custom' ? (item.garmentType || t('orders.custom_thobe')) : (item.name || t('orders.ready_made'));
              const entry = productMap.get(key) || { name: key, quantity: 0, total: 0 };
              entry.quantity += qty;
              entry.total += Number(item.price || 0) * qty;
              productMap.set(key, entry);
            });
          }
        });

        const productBreakdown = Array.from(productMap.values()).sort((a, b) => b.quantity - a.quantity);

        const { data: entries, error: entriesErr } = await supabase
          .from('shift_entries')
          .select('*')
          .eq('shift_id', shift.id);

        let dynamicPayouts = [];
        let dynamicDeposits = [];

        if (!entriesErr && entries) {
          dynamicPayouts = entries
            .filter((e: any) => e.entry_type === 'payout')
            .map((e: any) => ({ amount: Number(e.amount || 0) }));

          dynamicDeposits = entries
            .filter((e: any) => e.entry_type === 'deposit')
            .map((e: any) => ({ amount: Number(e.amount || 0) }));
        } else {
          dynamicPayouts = Array.isArray(shift.payouts) ? shift.payouts : [];
          dynamicDeposits = Array.isArray(shift.deposits) ? shift.deposits : [];
        }

        const expenses = dynamicPayouts.reduce((sum, p) => sum + p.amount, 0) || 0;
        const totalDeposits = dynamicDeposits.reduce((sum, d) => sum + d.amount, 0) || 0;

        const fresh: ShiftTotals = {
          cash,
          card,
          bank_transfer,
          credit,
          cashReturns,
          totalReturns,
          returnCount,
          expenses,
          totalDeposits,
          taxes,
          totalSales,
          grossSales,
          discounts,
          orderCount,
          itemsSoldCount,
          productBreakdown
        };
        setTotals(fresh);

        // The cash lines the dialog shows come from the server, by the same
        // rules close_shift settles on (payments on the shift). The sums above
        // only see orders stamped with this shift, which leaves out a
        // tailoring deposit or a later settlement.
        const { data: cashData, error: cashErr } = await supabase.rpc('get_shift_cash_balance', { p_shift_id: shift.id });
        setServerCash(cashErr ? null : parseShiftCashBalance(cashData));
        return fresh;
      } catch (error) {
        handleError(error as any, OperationType.GET, 'orders');
        return totals;
      }
  };

  useEffect(() => {
    setLoading(true);
    fetchShiftData().finally(() => setLoading(false));
  }, [shift.id, tenantId]);

  // المعروض أثناء الكتابة فقط -- عرض استرشادي قبل الإرسال؛ close_shift هو
  // من يحسب كل الأرقام الحقيقية من SQL عند الإغلاق الفعلي (seen-cto-code-
  // review-2026-11-13.md CASH-07/CASH-12: لا حساب أو كتابة من المتصفح بعد
  // الآن للأرقام المالية).
  const cashLines = previewCashLines(serverCash, {
    opening: shift.openingBalance,
    cash: totals.cash,
    deposits: totals.totalDeposits,
    cashReturns: totals.cashReturns,
    withdrawals: totals.expenses,
  });
  const expectedCash = cashLines.expected;
  const discrepancy = actualCash ? Number(actualCash) - expectedCash : 0;
  const hasDiscrepancy = actualCash !== '' && discrepancy !== 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actualCash) return;
    if (hasDiscrepancy && !reason) {
      toastError(t('shift_closing.reason_required'));
      return;
    }
    // close_shift itself re-checks this server-side (the real guard, since
    // RLS alone used to let any staff member in the tenant update any
    // shift row) -- this client check only avoids a round-trip for the
    // common case.
    if (!canCloseThisShift) {
      toastError(t('shift_closing.not_authorized', 'لا تملك صلاحية إغلاق وردية موظف آخر'));
      return;
    }
    // P3.4 / RELIABILITY-07: sales of this shift still waiting on this device
    // would be refused once the shift is closed -- sync them first.
    const unsynced = await getUnsyncedCountForShift(shift.id).catch(() => 0);
    if (unsynced > 0) {
      toastError(t('shift_closing.unsynced_sales', { count: unsynced }));
      return;
    }

    setIsSubmitting(true);
    try {
      const operationId = globalThis.crypto.randomUUID();
      const { data: result, error } = await supabase.rpc('close_shift', {
        p_operation_id: operationId,
        p_shift_id: shift.id,
        p_actual_cash: Number(actualCash),
        p_reason: hasDiscrepancy ? reason : null
      });

      if (error) {
        if (/مغلقة بالفعل/.test(error.message)) {
          toastError(t('shift_closing.already_closed', 'هذه الوردية مُغلَقة مسبقاً -- أُعيد تحميل بياناتها.'));
          onClosed();
          return;
        }
        throw error;
      }

      const endTime = new Date().toISOString();

      // Keep data for the report view -- figures come from the RPC's own
      // server-computed result, not from anything the browser calculated.
      setClosedShiftData({
        ...shift,
        status: 'closed',
        endTime,
        actualCash: Number(actualCash),
        expectedCash: Number(result.expected_cash),
        discrepancy: Number(result.discrepancy),
        discrepancyReason: Number(result.discrepancy) !== 0 ? reason : '',
        totals: result.totals as ShiftTotals
      });
    } catch (error) {
      handleError(error as any, OperationType.UPDATE, 'shifts');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
      </div>
    );
  }

  // Show Z-Report after closing
  if (closedShiftData) {
    return (
      <div className="fixed inset-0 z-[100] overflow-y-auto bg-surface-muted">
        <ZReport 
          data={closedShiftData} 
          onClose={onClosed} 
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('shift_closing.title')}
        className="relative w-full max-w-[clamp(320px,94vw,560px)] max-h-[90vh] overflow-y-auto rounded-[var(--radius-card)] bg-[var(--surface)] shadow-2xl flex flex-col my-auto text-right"
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        <form onSubmit={handleSubmit} className="flex flex-col h-full">
          {/* Header (Fixed) */}
          <div className="sticky top-0 z-10 flex items-center justify-between p-4 main-640:p-6 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-brand/10 text-brand rounded-2xl">
                <Calculator size={22} />
              </div>
              <div>
                <h2 className="text-base main-640:text-lg font-black text-content">{t('shift_closing.title')}</h2>
                <p className="text-sm text-content-muted font-bold mt-0.5">{t('shift_closing.desc')}</p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label={t('common.close')} className="p-2 hover:bg-surface-muted rounded-full transition-colors shadow-sm text-content-muted cursor-pointer">
              <X size={20} />
            </button>
          </div>

          {/* Body (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-4 main-640:p-6 space-y-4 main-640:space-y-6">
            <div className="bg-surface-muted p-4 rounded-2xl space-y-2">
              <div className="flex justify-between text-sm font-bold text-content-muted">
                <span>{t('shift_closing.opening_balance')}</span>
                <span><PriceDisplay amount={cashLines.opening} /></span>
              </div>
              <div className="flex justify-between text-sm font-bold text-content-muted">
                <span>{t('shift_closing.cash_sales')}</span>
                <SignedAmount amount={cashLines.cash} sign="+" />
              </div>
              <div className="flex justify-between text-sm font-bold text-content-muted">
                <span>{t('shift_closing.cash_returns')}</span>
                <SignedAmount amount={cashLines.cashReturns} sign="-" />
              </div>
              <div className="flex justify-between text-sm font-bold text-content-muted">
                <span>{t('shift_closing.cash_deposits')}</span>
                <SignedAmount amount={cashLines.deposits} sign="+" />
              </div>
              <div className="flex justify-between text-sm font-bold text-content-muted">
                <span>{t('shift_closing.cash_withdrawals')}</span>
                <SignedAmount amount={cashLines.withdrawals} sign="-" />
              </div>
              <div className="pt-2 border-t border-border flex justify-between text-sm main-640:text-base font-black text-content">
                <span>{t('shift_closing.expected_cash')}</span>
                <span><PriceDisplay amount={expectedCash} /></span>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="shift-actual-cash" className="text-sm font-black text-content-muted uppercase ml-1">{t('shift_closing.actual_cash_label')}</label>
              <NumberField
                id="shift-actual-cash"
                kind="money" keepZero /* a drawer counted at 0 stays written */
                required
                value={actualCash === '' ? null : Number(actualCash)}
                onValueChange={(n) => setActualCash(n === null ? '' : String(n))}
                className="w-full px-4 py-2.5 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-bold text-base main-640:text-lg text-center text-content"
                placeholder="0.00"
              />
            </div>

            {actualCash !== '' && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className={cn(
                  "p-4 rounded-2xl border-2 flex flex-col gap-3",
                  discrepancy === 0 ? "border-success bg-success/10" : "border-danger bg-danger/10"
                )}
              >
                <div className="flex items-center gap-2">
                  {discrepancy === 0 ? (
                    <CheckCircle2 className="text-success" size={18} />
                  ) : (
                    <AlertTriangle className="text-danger" size={18} />
                  )}
                  <span className={cn(
                    "font-black text-sm",
                    discrepancy === 0 ? "text-success" : "text-danger"
                  )}>
                    {discrepancy === 0 ? t('shift_closing.match_status') : discrepancy > 0 ? <span className="flex items-center gap-1">{t('shift_closing.surplus')} <PriceDisplay amount={Math.abs(discrepancy)} /></span> : <span className="flex items-center gap-1">{t('shift_closing.shortage')} <PriceDisplay amount={Math.abs(discrepancy)} /></span>}
                  </span>
                </div>
                
                {hasDiscrepancy && (
                  <textarea 
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full p-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-danger/20 focus:border-danger font-bold text-sm resize-none text-content"
                    placeholder={t('shift_closing.reason_placeholder')}
                    rows={2}
                  />
                )}
              </motion.div>
            )}
          </div>

          {/* Footer (Fixed) */}
          <div className="sticky bottom-0 z-10 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] main-640:px-6 main-640:pt-6 main-640:pb-[calc(1.5rem+env(safe-area-inset-bottom))] border-t border-[var(--border)] bg-[var(--surface)] shrink-0">
            {!canCloseThisShift && (
              <p className="text-danger text-sm font-bold text-center mb-2">
                {t('shift_closing.not_authorized', 'لا تملك صلاحية إغلاق وردية موظف آخر')}
              </p>
            )}
            <button
              type="submit"
              disabled={isSubmitting || !actualCash || (hasDiscrepancy && !reason) || !canCloseThisShift}
              className="w-full bg-brand text-white py-3 main-640:py-3.5 rounded-2xl font-black text-sm main-640:text-base hover:bg-brand/90 transition-all shadow-lg shadow-brand/20 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? t('shift_closing.closing_shift') : t('shift_closing.confirm_close')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
