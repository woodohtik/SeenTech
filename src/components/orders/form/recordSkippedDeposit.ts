import i18n from 'i18next';
import { supabase } from '../../../lib/supabase/client';
import { SHIFT_CASH_CHANGED_EVENT } from '../../../services/tailoringOrderService';
import { sentPaymentMethod } from '../../../utils/paymentStatus';
import { depositParts, type PaymentPart } from '../../../utils/splitPayment';
import { celebrate } from '../../celebrate/celebrate';

/** A new order's deposit left out for want of an open shift: what was typed, kept to record later. */
export interface SkippedDeposit {
  amount: number;
  /** What it was paid with: cash or network (in parts, the larger part's). */
  method: 'cash' | 'network';
  /** Cash + network (seen-split-payment-task.md): both parts, recorded together. */
  parts?: PaymentPart[];
  /** One per left-out deposit, so a second press records it once (record_order_payment). */
  operationId: string;
}

/** The deposit typed and not recorded (the save's «احفظ بدون العربون», or the database's `deposit_skipped`), or undefined. */
export function skippedDeposit(typed: number, recorded: number, databaseSkipped: boolean, paidWith?: string | null, paidCash = 0): SkippedDeposit | undefined {
  if (!(typed > 0) || (recorded > 0 && !databaseSkipped)) return undefined;
  const method = sentPaymentMethod(typed, paidWith, paidCash) === 'network' ? 'network' : 'cash';
  return { amount: typed, method, parts: depositParts(typed, paidWith, paidCash), operationId: globalThis.crypto.randomUUID() };
}

/**
 * «افتح الوردية وسجّل العربون» (seen-order-invoice-partial-payment-task.md, Q3): the same amount, on the same
 * order, on the shift just opened -- a real payment, counted in the shift's drawer. The first amount received
 * issues the tax invoice (app_auto_issue_tax_invoice). Throws the database's refusal.
 */
export async function recordSkippedDeposit(orderId: string, deposit: SkippedDeposit, shiftId: string | null, note: string): Promise<{ paidAmount: number; remainingAmount: number }> {
  // In parts: both together or neither, a history line for each (record_order_payment_split).
  const { data, error } = deposit.parts ? await supabase.rpc('record_order_payment_split', {
    p_operation_id: deposit.operationId,
    p_order_id: orderId,
    p_shift_id: shiftId,
    p_parts: deposit.parts.map((p) => ({ ...p, note: i18n.t('orders.split.part_note', { note, method: i18n.t(`common.payment_methods.${p.method}`), amount: p.amount.toFixed(2) }) })),
  }) : await supabase.rpc('record_order_payment', {
    p_operation_id: deposit.operationId,
    p_order_id: orderId,
    p_amount: deposit.amount,
    p_method: deposit.method,
    p_shift_id: shiftId,
    p_notes: note,
  });
  if (error) throw error;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SHIFT_CASH_CHANGED_EVENT));
  void celebrate('first_payment'); // «مبروك» if it is the shop's first (seen-first-time-celebrations-task.md)
  return { paidAmount: Number(data?.paid_amount), remainingAmount: Number(data?.remaining_amount) };
}
