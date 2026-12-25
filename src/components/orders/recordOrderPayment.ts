import { supabase } from '../../lib/supabase/client';
import { partsToSend, type PaymentPart } from '../../utils/splitPayment';
import { celebrate } from '../celebrate/celebrate';

type T = (key: string, options?: Record<string, unknown>) => string;

export interface RecordOrderPaymentInput {
  /** One per press, so a second press records it once. */
  operationId: string;
  orderId: string;
  amount: number;
  /** `cash`, `network`, `bank_transfer`, or `split` (cash + network, seen-split-payment-task.md). */
  method: string;
  /** With `split`: the cash part; the network is the rest. */
  cash?: number;
  shiftId: string | null;
  /** The history's note for a payment made this way (`split` for the parts' shared start). */
  note: (method: string) => string;
  /** Delivered with the last riyal (the last part's, when in parts). */
  completeStatus?: string | null;
  completeStatusKey?: string | null;
  t: T;
}

/**
 * A payment on an order: one way through record_order_payment, as before; cash + network through
 * record_order_payment_split -- both parts or neither, a history line for each. A part of zero is an ordinary
 * payment of the other way. Throws the database's refusal. `parts`: what was paid, for the list's chip.
 */
export async function recordOrderPayment(i: RecordOrderPaymentInput): Promise<{ data: any; parts: PaymentPart[] }> {
  const complete = { p_complete_status: i.completeStatus ?? null, p_complete_status_key: i.completeStatusKey ?? null };
  const parts: PaymentPart[] = i.method === 'split'
    ? partsToSend(i.amount, i.cash ?? 0)
    : [{ method: i.method as PaymentPart['method'], amount: i.amount }];
  if (parts.length > 1) {
    const { data, error } = await supabase.rpc('record_order_payment_split', {
      p_operation_id: i.operationId,
      p_order_id: i.orderId,
      p_shift_id: i.shiftId,
      p_parts: parts.map((p) => ({ ...p, note: i.t('orders.split.part_note', { note: i.note('split'), method: i.t(`common.payment_methods.${p.method}`), amount: p.amount.toFixed(2) }) })),
      ...complete,
    });
    if (error) throw error;
    void celebrate(i.completeStatus ? ['first_payment', 'first_delivery'] : ['first_payment']);
    return { data, parts };
  }
  const [only] = parts;
  const { data, error } = await supabase.rpc('record_order_payment', {
    p_operation_id: i.operationId,
    p_order_id: i.orderId,
    p_amount: only.amount,
    p_method: only.method,
    p_shift_id: i.shiftId,
    p_notes: i.note(only.method),
    ...complete,
  });
  if (error) throw error;
  // «مبروك» the shop's first payment, and its first delivery when this one delivers (seen-first-time-celebrations-task.md).
  void celebrate(i.completeStatus ? ['first_payment', 'first_delivery'] : ['first_payment']);
  return { data, parts };
}
