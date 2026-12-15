/**
 * «المبيعات حسب طريقة الدفع» (seen-split-payment-task.md, phase 0 item 1): what came in, by the way it came in. An
 * order's payments, when read, are summed each by its own way -- 200 cash + 375 network is 200 and 375, and a cash
 * deposit settled by card is cash and card. An order with no payments read is counted as before: its paid amount
 * under its own payment_method.
 */
type T = (key: string) => string;
export interface PaidOrder {
  paymentMethod?: string | null;
  paidAmount?: number | null;
  payments?: Array<{ method?: string | null; amount?: number | string | null }>;
}

function wayName(method: string | null | undefined, t: T): string {
  const m = String(method || '').toLowerCase();
  if (m === 'cash') return t('billing.modal_method_cash');
  if (m === 'network' || m === 'card' || m === 'mada') return t('common.payment_methods.network');
  if (m === 'bank_transfer' || m === 'transfer') return t('common.payment_methods.bank_transfer');
  if (m === 'cash_on_delivery') return t('orders.payment_on_delivery_short');
  return t('common.other');
}

export function salesByPaymentMethod(orders: PaidOrder[], t: T): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (name: string, amount: number) => { out[name] = Math.round(((out[name] || 0) + amount) * 100) / 100; };
  for (const o of orders) {
    if (o.payments && o.payments.length) for (const p of o.payments) add(wayName(p.method, t), Number(p.amount) || 0);
    else add(wayName(o.paymentMethod, t), Number(o.paidAmount) || 0);
  }
  return out;
}
