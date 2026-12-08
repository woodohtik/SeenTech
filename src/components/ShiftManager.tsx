import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase/client';
import { handleError, OperationType } from '../lib/appErrors';
import { Shift } from '../types';
import { useStaff } from '../contexts/StaffContext';
import { Clock, DollarSign, User, Coins } from 'lucide-react';
import { cn, getCurrencySymbol } from '../lib/utils';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';

import { isRtlLang } from '../lib/direction';
import { dateTimeText } from '../lib/dateText';

interface ShiftManagerProps {
  tenantId: string;
  onShiftOpen: (shift: Shift) => void;
  /** Leaves without opening a shift (M8). Without it the window has no «إلغاء». */
  onCancel?: () => void;
  /** An explicit way on without a shift, named by the caller (e.g. «احفظ بدون العربون»): shift/useShiftGate. */
  alternative?: { label: string; onClick: () => void };
}

export default function ShiftManager({ tenantId, onShiftOpen, onCancel, alternative }: ShiftManagerProps) {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);

  const { currentStaff } = useStaff();
  const [loading, setLoading] = useState(true);
  const [openingBalance, setOpeningBalance] = useState<number | ''>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // M8 (seen-full-live-audit-2026-12-02-task.md): Esc leaves the window, as «إلغاء» does.
  useEffect(() => {
    if (!onCancel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  useEffect(() => {
    const checkActiveShift = async () => {
      if (!currentStaff) return;
      try {
        const { data, error } = await supabase
          .from('shifts')
          .select('*')
          .eq('tenant_id', tenantId)
          .eq('staff_id', currentStaff.id)
          .eq('status', 'open')
          .maybeSingle();

        if (error) throw error;
        if (data) {
          onShiftOpen({
            ...data,
            tenantId: data.tenant_id,
            staffId: data.staff_id,
            staffName: data.staff_name,
            openingBalance: data.opening_balance,
            closingBalance: data.closing_balance,
            actualCash: data.actual_cash,
            expectedCash: data.expected_cash,
            discrepancy: data.discrepancy,
            discrepancyReason: data.discrepancy_reason,
            startTime: data.start_time,
            endTime: data.end_time
          } as Shift);
        } else {
          // Round 4 M7 (founder question 3): suggest what the last closed shift
          // of this branch counted in the drawer; the employee can change it.
          let last = supabase.from('shifts').select('actual_cash').eq('tenant_id', tenantId).eq('status', 'closed');
          if (currentStaff.branchId) last = last.eq('branch_id', currentStaff.branchId);
          const { data: prev } = await last.order('end_time', { ascending: false }).limit(1).maybeSingle();
          if (prev && prev.actual_cash != null && Number(prev.actual_cash) >= 0) setOpeningBalance(Number(prev.actual_cash));
        }
      } catch (error) {
        handleError(error as any, OperationType.LIST, 'shifts');
      } finally {
        setLoading(false);
      }
    };
    checkActiveShift();
  }, [tenantId, currentStaff, onShiftOpen]);

  const handleOpenShift = async () => {
    if (!currentStaff) return;
    setIsSubmitting(true);
    const balanceValue = Number(openingBalance) || 0;
    try {
      // seen-cto-code-review-2026-11-13.md CASH-10: opening is now a single
      // atomic RPC (unique partial index + idempotency key) instead of a
      // plain insert, so a double-tap or a stale "no open shift" read can
      // never create two open shifts for the same staff member.
      const operationId = globalThis.crypto.randomUUID();
      const { data: openResult, error } = await supabase.rpc('open_shift', {
        p_operation_id: operationId,
        p_opening_balance: balanceValue,
        p_branch_id: currentStaff.branchId || null
      });
      if (error) throw error;

      const { data: newShift, error: fetchError } = await supabase
        .from('shifts')
        .select('*')
        .eq('id', openResult.shift_id)
        .single();
      if (fetchError) throw fetchError;

      // open_shift already writes the audit log entry server-side (with
      // the real caller resolved from the DB, not trusted from the
      // client) -- no client-side logEmployeeAction call needed here.

      onShiftOpen({
        ...newShift,
        tenantId: newShift.tenant_id,
        staffId: newShift.staff_id,
        staffName: newShift.staff_name,
        openingBalance: newShift.opening_balance,
        closingBalance: newShift.closing_balance,
        actualCash: newShift.actual_cash,
        expectedCash: newShift.expected_cash,
        discrepancy: newShift.discrepancy,
        discrepancyReason: newShift.discrepancy_reason,
        startTime: newShift.start_time,
        endTime: newShift.end_time
      } as Shift);
    } catch (error) {
      handleError(error as any, OperationType.WRITE, 'shifts');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand"></div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-[150] p-4 overflow-y-auto" dir={isRtl ? 'rtl' : 'ltr'}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={t('shift_manager.title')}
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 350 }}
        className="bg-surface rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-border flex flex-col text-right my-auto"
      >
        {/* Header */}
        <div className="p-6 border-b border-border bg-surface-muted/40 text-center relative">
          <div className="mx-auto w-12 h-12 bg-brand/10 text-brand rounded-2xl flex items-center justify-center mb-3">
            <Coins size={24} />
          </div>
          <h2 className="text-xl font-black text-content">{t('shift_manager.title')}</h2>
          <p className="text-sm font-bold text-content-muted mt-1">{t('shift_manager.desc')}</p>
        </div>
        
        {/* Body Content */}
        <div className="p-6 space-y-6">
          {/* Staff Info Details Card */}
          <div className="bg-surface-muted/30 p-4 rounded-2xl space-y-3.5 border border-border">
            <div className="flex items-center gap-3 text-content-muted">
              <User size={18} className="text-brand shrink-0" />
              <span className="text-sm font-bold">{t('shift_manager.current_staff')}</span>
              <span className="text-sm font-extrabold text-content">{currentStaff?.name || '—'}</span>
            </div>
            <div className="flex items-center gap-3 text-content-muted">
              <Clock size={18} className="text-brand shrink-0" />
              <span className="text-sm font-bold font-sans">{t('shift_manager.start_time')}</span>
              <span className="text-sm font-extrabold text-content">
                {dateTimeText(new Date())}
              </span>
            </div>
          </div>

          {/* Opening balance field */}
          <div className="space-y-2">
            <label htmlFor="shift-opening-balance" className="block text-sm font-black text-content-muted uppercase">
              {t('shift_manager.opening_balance_label')}
            </label>
            <div className="relative">
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-content-muted font-bold self-center">
                <Coins size={20} className="text-brand" />
              </span>
              <input id="shift-opening-balance"
                type="number"
                value={openingBalance}
                onChange={(e) => {
                  const val = e.target.value;
                  setOpeningBalance(val === '' ? '' : Number(val));
                }}
                className="w-full px-20 py-4 bg-surface-muted/50 border border-border rounded-xl focus:ring-2 focus:ring-brand focus:border-brand outline-none text-2xl font-black text-content text-center"
                placeholder={t('shift_manager.opening_balance_placeholder')}
                min="0"
                step="any"
              />
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-black text-content-muted bg-surface px-3 py-1.5 rounded-lg border border-border shadow-xs">
                {getCurrencySymbol()}
              </span>
            </div>
            <p className="text-sm text-content-muted leading-relaxed">
              {t('shift_manager.opening_balance_hint')}
            </p>
          </div>

          {/* Action button */}
          <button 
            onClick={handleOpenShift}
            disabled={isSubmitting || (openingBalance !== '' && openingBalance < 0)}
            className="w-full bg-brand text-white py-4 rounded-xl font-black text-base hover:bg-brand/90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none shadow-lg shadow-brand/10 flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{t('shift_manager.opening_shift')}</span>
              </>
            ) : (
              <span>{t('shift_manager.confirm_open')}</span>
            )}
          </button>
          {alternative && (
            <button type="button" onClick={alternative.onClick} disabled={isSubmitting}
              className="w-full min-h-12 rounded-xl border border-border bg-surface px-3 text-content font-black text-base hover:bg-surface-muted transition-colors cursor-pointer disabled:opacity-50">
              {alternative.label}
            </button>
          )}
          {onCancel && (
            <button type="button" onClick={onCancel} disabled={isSubmitting}
              className="w-full h-12 rounded-xl border border-border bg-surface text-content font-black text-base hover:bg-surface-muted transition-colors cursor-pointer disabled:opacity-50">
              {t('common.cancel')}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
