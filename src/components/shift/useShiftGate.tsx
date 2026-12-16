import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useStaff } from '../../contexts/StaffContext';
import { cachedOpenShift } from '../../lib/offline/posOfflineState';
import { cn } from '../../lib/utils';
import ShiftManager from '../ShiftManager';

/**
 * seen-remove-pos-mens-tailoring-task.md, phase 2: the shift is opened where the
 * money is taken.
 *
 * The database refuses a payment without an open shift (record_order_payment,
 * process_sales_return) and leaves a new order's deposit out
 * (create_tailoring_order). Opening one used to mean a trip to the selling
 * screen. This is the same window (ShiftManager) and the same functions, shown
 * at the pay point: a notice under the amount, and a gate before the save.
 *
 * `open`: true, false, or null when it is not known (still reading, or no
 * network and nothing remembered) -- then nothing is held and nothing is
 * claimed: the server decides, as it always did.
 */
export type ShiftGateAnswer = 'open' | 'skip' | 'cancel';

export interface ShiftGate {
  /** undefined until the first read. */
  open: boolean | null | undefined;
  /** Before taking money: 'open' to go on, 'skip' for the window's explicit way round (`skipLabel`), 'cancel' to stop. */
  ensure: (options?: { skipLabel?: string }) => Promise<ShiftGateAnswer>;
  /** «ما فيه وردية مفتوحة» + «افتح الوردية», when money is being taken and no shift is open. */
  notice: (amount: number, tone?: 'onBrand' | 'plain', slim?: boolean) => React.ReactNode;
  /** The shift window; render it once. */
  window: React.ReactNode;
  /** The open shift's id as last read (after `ensure`): for the calls that name the shift. */
  currentShiftId: () => string | null;
}

export function useShiftGate(tenantId: string | null | undefined): ShiftGate {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const staffId = currentStaff?.id;
  const [open, setOpen] = useState<boolean | null | undefined>(undefined);
  const [asking, setAsking] = useState<{ skipLabel?: string } | null>(null);
  const answer = useRef<((a: ShiftGateAnswer) => void) | null>(null);
  const shiftId = useRef<string | null>(null);

  const read = useCallback(async (): Promise<boolean | null> => {
    if (!tenantId || !staffId) return null;
    const { data, error } = await supabase.from('shifts').select('id').eq('tenant_id', tenantId).eq('staff_id', staffId).eq('status', 'open').maybeSingle();
    // Unreadable is not «no shift»: the one this device last saw open, else not known.
    const cached = error ? cachedOpenShift(tenantId, staffId) : null;
    const next = error ? (cached ? true : null) : Boolean(data);
    shiftId.current = (error ? cached?.id : data?.id) ?? null;
    setOpen(next);
    return next;
  }, [tenantId, staffId]);

  useEffect(() => { void read(); }, [read]);

  const settle = (a: ShiftGateAnswer) => {
    setAsking(null);
    answer.current?.(a);
    answer.current = null;
  };

  const ensure = useCallback(async (options?: { skipLabel?: string }): Promise<ShiftGateAnswer> => {
    const now = await read();
    if (now !== false) return 'open';
    return new Promise<ShiftGateAnswer>((resolve) => {
      answer.current = resolve;
      setAsking({ skipLabel: options?.skipLabel });
    });
  }, [read]);

  const notice = (amount: number, tone: 'onBrand' | 'plain' = 'plain', slim = false) => (open === false && amount > 0 ? (
    <div data-shift-notice role="status" className={cn('flex flex-wrap items-center justify-between gap-2 rounded-xl text-sm font-bold', slim ? 'p-0.5 ps-2' : 'px-3 py-1.5',
      tone === 'onBrand' ? 'bg-surface/15 text-white' : 'border border-warning bg-surface text-content')}>
      <span className="flex items-center gap-1.5"><Clock size={16} aria-hidden="true" className="shrink-0" />{t('shift_gate.no_open_shift')}</span>
      <button type="button" onClick={() => setAsking({})} data-touch-ok={slim ? '' : undefined}
        className={cn('rounded-lg px-3 text-sm font-black', slim ? 'min-h-8 pointer-coarse:min-h-11' : 'min-h-11', tone === 'onBrand' ? 'bg-surface text-brand' : 'bg-brand text-white')}>
        {t('shift_gate.open_shift')}
      </button>
    </div>
  ) : null);

  const window = asking && tenantId ? (
    <ShiftManager tenantId={tenantId}
      onShiftOpen={(shift) => { shiftId.current = shift.id ?? null; setOpen(true); settle('open'); }}
      onCancel={() => settle('cancel')}
      alternative={asking.skipLabel ? { label: asking.skipLabel, onClick: () => settle('skip') } : undefined} />
  ) : null;

  return { open, ensure, notice, window, currentShiftId: () => shiftId.current };
}

/**
 * What a new order saves as its deposit. Money with no open shift asks for the
 * shift first; the database would otherwise save the order and leave the
 * deposit out (create_tailoring_order, `deposit_skipped`). Returns the amount
 * to save, 0 for the window's «احفظ بدون العربون», or null when the save is called off.
 */
export async function depositAfterGate(gate: Pick<ShiftGate, 'ensure'>, amount: number, skipLabel: string): Promise<number | null> {
  if (!(amount > 0)) return amount;
  const answer = await gate.ensure({ skipLabel });
  return answer === 'cancel' ? null : answer === 'skip' ? 0 : amount;
}
