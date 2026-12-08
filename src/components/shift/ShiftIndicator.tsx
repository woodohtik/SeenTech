import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { SHIFT_CASH_CHANGED_EVENT } from '../../services/tailoringOrderService';
import { PriceDisplay } from '../PriceDisplay';
import { cn } from '../../lib/utils';

/**
 * seen-remove-pos-mens-tailoring-task.md, phase 2 item 5: the shift's state at
 * the head of the orders and of «الوصول السريع» -- «الوردية مفتوحة · الرصيد» or
 * «ما فيه وردية». Pressing it opens «الصندوق والفواتير» (/sales), where the
 * shift is opened, fed and closed.
 *
 * For whoever runs a shift (shifts.manage). The balance is the drawer's, by the
 * same function the sales screen reads (get_shift_cash_balance). When the
 * shift cannot be read (no network) it says nothing, never a false «no shift».
 */
export default function ShiftIndicator({ tenantId, className }: { tenantId: string; className?: string }) {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff ?? null);
  const allowed = hasPermission('shifts.manage');
  const staffId = currentStaff?.id;
  const [shift, setShift] = useState<{ open: boolean; balance: number | null } | null>(null);

  useEffect(() => {
    if (!allowed || !tenantId || !staffId) return;
    let live = true;
    const read = async () => {
      const { data, error } = await supabase.from('shifts').select('id').eq('tenant_id', tenantId).eq('staff_id', staffId).eq('status', 'open').maybeSingle();
      if (!live) return;
      if (error) { setShift(null); return; }
      if (!data) { setShift({ open: false, balance: null }); return; }
      const { data: balance, error: balanceError } = await supabase.rpc('get_shift_cash_balance', { p_shift_id: data.id });
      // One row of the drawer's numbers (opening, sales, deposits, withdrawals, returns, total), as the sales screen reads it.
      const row = (Array.isArray(balance) ? balance[0] : balance) as { total?: number | string } | null | undefined;
      const total = balanceError || row?.total == null ? NaN : Number(row.total);
      if (live) setShift({ open: true, balance: Number.isFinite(total) ? total : null });
    };
    void read();
    // A deposit taken with a new order changes the drawer: the same signal the sales screen listens to.
    const onCash = () => { void read(); };
    window.addEventListener(SHIFT_CASH_CHANGED_EVENT, onCash);
    return () => { live = false; window.removeEventListener(SHIFT_CASH_CHANGED_EVENT, onCash); };
  }, [allowed, tenantId, staffId]);

  if (!allowed || !shift) return null;
  return (
    <Link to="/sales" data-shift-indicator={shift.open ? 'open' : 'none'}
      className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-3 text-sm font-bold',
        shift.open ? 'border-success/30 bg-[var(--seen-success-bg)] text-success' : 'border-border bg-surface text-content-muted', className)}>
      <Clock size={16} aria-hidden="true" className="shrink-0" />
      {shift.open ? (
        <span>{t('shift_gate.shift_open')}{shift.balance !== null && <> · <PriceDisplay amount={shift.balance} /></>}</span>
      ) : t('shift_gate.no_shift')}
    </Link>
  );
}
