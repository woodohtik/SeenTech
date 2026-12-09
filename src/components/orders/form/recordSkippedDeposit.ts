import { supabase } from '../../../lib/supabase/client';
import { SHIFT_CASH_CHANGED_EVENT } from '../../../services/tailoringOrderService';

/** A new order's deposit left out for want of an open shift: what was typed, kept to record later. */
export interface SkippedDeposit {
  amount: number;
  /** What it was paid with: cash or network. */
  method: 'cash' | 'network';
  /** One per left-out deposit, so a second press records it once (record_order_payment). */
  operationId: string;
}

/** The deposit typed and not recorded (the save's «احفظ بدون العربون», or the database's `deposit_skipped`), or undefined. */
export function skippedDeposit(typed: number, recorded: number, databaseSkipped: boolean, paidWith?: string | null): SkippedDeposit | undefined {
  if (!(typed > 0) || (recorded > 0 && !databaseSkipped)) return undefined;
  return { amount: typed, method: paidWith === 'network' ? 'network' : 'cash', operationId: globalThis.crypto.randomUUID() };
}

/**
 * «افتح الوردية وسجّل العربون» (seen-order-invoice-partial-payment-task.md, Q3): the same amount, on the same
 * order, on the shift just opened -- a real payment, counted in the shift's drawer. The first amount received
 * issues the tax invoice (app_auto_issue_tax_invoice). Throws the database's refusal.
 */
export async function recordSkippedDeposit(orderId: string, deposit: SkippedDeposit, shiftId: string | null, note: string): Promise<{ paidAmount: number; remainingAmount: number }> {
  const { data, error } = await supabase.rpc('record_order_payment', {
    p_operation_id: deposit.operationId,
    p_order_id: orderId,
    p_amount: deposit.amount,
    p_method: deposit.method,
    p_shift_id: shiftId,
    p_notes: note,
  });
  if (error) throw error;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SHIFT_CASH_CHANGED_EVENT));
  return { paidAmount: Number(data?.paid_amount), remainingAmount: Number(data?.remaining_amount) };
}
