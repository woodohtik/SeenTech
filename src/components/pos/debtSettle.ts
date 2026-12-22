import { supabase } from '../../lib/supabase/client';
import type { DebtOrderSummary } from './debtOrderSummary';
import { celebrate } from '../celebrate/celebrate';

/**
 * A customer's debt, one function for the two places that settle it: the
 * selling screen (POS.tsx) and the customer's page (customers/CustomerDebtSettle,
 * seen-remove-pos-mens-tailoring-task.md, phase 4). Moved as it was from POS.tsx.
 */

/** The customer's orders with money still owed (not the cancelled ones), oldest first. */
export async function loadDebtOrders(customerId: string): Promise<DebtOrderSummary[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('id, order_number, order_date, total_amount, paid_amount, remaining_amount')
    .eq('customer_id', customerId)
    .neq('status', 'cancelled')
    .gt('remaining_amount', 0)
    .order('order_date', { ascending: true });
  if (error) throw error;
  return (data || []).map((o: any) => ({
    id: o.id,
    orderNumber: o.order_number,
    orderDate: o.order_date,
    totalAmount: Number(o.total_amount) || 0,
    paidAmount: Number(o.paid_amount) || 0,
    remainingAmount: Number(o.remaining_amount) || 0,
  }));
}

/**
 * A cash payment on one order's debt, through record_order_payment: a real
 * payments row and order_history row, counted in the shift's drawer. Throws
 * the database's refusal. Returns the order's paid and remaining amounts after it.
 */
export async function payDebtOrder(orderId: string, amount: number, shiftId: string | null): Promise<{ paidAmount: number; remainingAmount: number }> {
  const { data: result, error } = await supabase.rpc('record_order_payment', {
    p_operation_id: globalThis.crypto.randomUUID(),
    p_order_id: orderId,
    p_amount: amount,
    p_method: 'cash',
    p_shift_id: shiftId,
  });
  if (error) throw error;
  void celebrate('first_payment'); // «مبروك» if it is the shop's first (seen-first-time-celebrations-task.md)
  return { paidAmount: Number(result.paid_amount), remainingAmount: Number(result.remaining_amount) };
}
