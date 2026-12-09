/**
 * seen-order-invoice-partial-payment-task.md, Q2: «دفع جزئي» is a state, not a way to pay. What is paid against the
 * total decides it -- «عند الاستلام», «دفع جزئي» or «مدفوع» -- and the staff choose only what the money was paid
 * with (cash or network), so the shift's close counts a cash deposit as cash.
 */
export type PayState = 'unpaid' | 'partial' | 'paid';
type T = (key: string) => string;
const CENT = 0.005;

export function payState(total: number, paid: number): PayState {
  if (!(paid > CENT)) return 'unpaid';
  return paid < total - CENT ? 'partial' : 'paid';
}

/** What a new order sends as its payment method: never `partial`. */
export function sentPaymentMethod(paid: number, paidWith?: string | null): 'cash' | 'network' | 'cash_on_delivery' {
  if (!(paid > CENT)) return 'cash_on_delivery';
  return paidWith === 'network' ? 'network' : 'cash';
}

/** The list's words: worked out from what is paid. An old order saved as `partial` reads as it did. */
export function orderPaymentLabel(o: { paymentMethod?: string | null; totalAmount?: number; paidAmount?: number }, t: T, short = false): string {
  const m = o.paymentMethod;
  if (m === 'partial') return t(short ? 'orders.payment_deferred_partial_short' : 'orders.payment_deferred_partial');
  const onDelivery = t(short ? 'orders.payment_on_delivery_short' : 'common.payment_methods.cash_on_delivery');
  const total = Number(o.totalAmount) || 0;
  const state = payState(total, Number(o.paidAmount) || 0);
  if (state === 'unpaid' && total > CENT) return onDelivery;
  // An order saved «عند الاستلام» does not say what its later payments were made with: «دفع جزئي» alone.
  if (m === 'cash_on_delivery') return state === 'partial' ? t('common.payment_methods.partial') : onDelivery;
  const how = m === 'network' || m === 'card' ? t('orders.payment_network_card') : m === 'bank_transfer' ? t('pos.bank_transfer') : t('common.payment_methods.cash');
  return state === 'partial' ? `${t('common.payment_methods.partial')} · ${how}` : how;
}

/** The invoice's words (Arabic and English): the way it was paid, with «دفع جزئي» before it while something is left. */
export function invoicePaymentLabels(method: string | null | undefined, total: number, paid: number, t: T): { ar: string; en: string } {
  const m = String(method || 'cash').toLowerCase();
  const card = m === 'network' || m === 'card' || m === 'mada';
  const transfer = m === 'bank_transfer' || m === 'transfer';
  const credit = m === 'partial' || m === 'credit';
  const cod = m === 'cash_on_delivery' || m === 'cod';
  const ar = card ? t('pos.card') : transfer ? t('pos.bank_transfer') : credit ? t('pos.partial_credit') : cod ? t('common.payment_methods.cash_on_delivery') : t('pos.cash');
  const en = card ? 'Card/Mada' : transfer ? 'Bank Transfer' : credit ? 'Credit/Partial' : cod ? 'Cash on Delivery' : 'Cash';
  if (credit || payState(total, paid) !== 'partial') return { ar, en };
  if (cod) return { ar: t('common.payment_methods.partial'), en: 'Partial' };
  return { ar: `${t('common.payment_methods.partial')} · ${ar}`, en: `Partial · ${en}` };
}
