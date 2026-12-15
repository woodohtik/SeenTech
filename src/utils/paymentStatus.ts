import { mainMethod, partsToSend } from './splitPayment';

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

/**
 * What a new order sends as its payment method: never `partial`. Paid in parts (`split`, seen-split-payment-task.md):
 * the larger part's way, equal parts cash -- `paidCash` is the cash part.
 */
export function sentPaymentMethod(paid: number, paidWith?: string | null, paidCash = 0): 'cash' | 'network' | 'cash_on_delivery' {
  if (!(paid > CENT)) return 'cash_on_delivery';
  if (paidWith === 'split') return mainMethod(partsToSend(paid, paidCash)) === 'network' ? 'network' : 'cash';
  return paidWith === 'network' ? 'network' : 'cash';
}

/** The list's words: worked out from what is paid. An old order saved as `partial` reads as it did. */
export function orderPaymentLabel(o: { paymentMethod?: string | null; totalAmount?: number; paidAmount?: number; payments?: PaymentLine[] }, t: T, short = false): string {
  const m = o.paymentMethod;
  // Its payments, when read, say how it was paid -- every way (the staging trial of seen-full-live-test-2026-12-13-task.md).
  const ways = o.payments ? paidByWay(o.payments) : [];
  if (ways.length && m !== 'partial') {
    const state = payState(Number(o.totalAmount) || 0, Number(o.paidAmount) || 0);
    const how = ways.map(([w]) => t(LIST_KEY[w])).join(' + ');
    return state === 'partial' ? `${t('common.payment_methods.partial')} · ${how}` : how;
  }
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

/** One row of the order's `payments`: what was paid, and how. */
export type PaymentLine = { method?: string | null; amount?: number | string | null };
type Way = 'cash' | 'card' | 'transfer';
const wayOf = (method: string | null | undefined): Way => {
  const m = String(method || 'cash').toLowerCase();
  return m === 'network' || m === 'card' || m === 'mada' ? 'card' : m === 'bank_transfer' || m === 'transfer' ? 'transfer' : 'cash';
};
// «شبكة» prints «شبكة خارجية» (seen-split-payment-task.md, the founder, 15 December): its own key, for paper only.
const WAY_KEY: Record<Way, string> = { cash: 'common.payment_methods.cash', card: 'common.payment_methods.network_printed', transfer: 'common.payment_methods.bank_transfer' };
/** The list's own words for a way (as orderPaymentLabel always said them). */
const LIST_KEY: Record<Way, string> = { cash: 'common.payment_methods.cash', card: 'orders.payment_network_card', transfer: 'pos.bank_transfer' };
const WAY_EN: Record<Way, string> = { cash: 'Cash', card: 'Card', transfer: 'Bank Transfer' };

/** What each way took in, in the order first paid; a way that nets to nothing (paid back) is left out. */
function paidByWay(payments: PaymentLine[]): [Way, number][] {
  const sums = new Map<Way, number>();
  for (const p of payments) sums.set(wayOf(p.method), (sums.get(wayOf(p.method)) || 0) + (Number(p.amount) || 0));
  return [...sums].filter(([, sum]) => sum > CENT);
}

/**
 * The invoice's words (Arabic and English): the way it was paid, with «دفع جزئي» before it while something is left.
 * Given the order's payments (seen-full-live-test-2026-12-13-task.md, م1), they decide it: paid more than one way reads
 * the ways' names in the order first paid, «نقدي + شبكة خارجية / Cash + Card» -- no amounts, and no «دفع جزئي ·»
 * (on 80mm it broke the line in two; «المتبقي» says it) -- seen-split-payment-task.md, the founder, 15 December.
 * One way, its name; «شبكة» prints «شبكة خارجية».
 */
export function invoicePaymentLabels(method: string | null | undefined, total: number, paid: number, t: T, payments?: PaymentLine[]): { ar: string; en: string } {
  const ways = payments ? paidByWay(payments) : [];
  if (ways.length > 1) return { ar: ways.map(([w]) => t(WAY_KEY[w])).join(' + '), en: ways.map(([w]) => WAY_EN[w]).join(' + ') };
  if (ways.length === 1) method = ways[0][0] === 'card' ? 'network' : ways[0][0] === 'transfer' ? 'bank_transfer' : 'cash';
  const m = String(method || 'cash').toLowerCase();
  const card = m === 'network' || m === 'card' || m === 'mada';
  const transfer = m === 'bank_transfer' || m === 'transfer';
  const credit = m === 'partial' || m === 'credit';
  const cod = m === 'cash_on_delivery' || m === 'cod';
  const ar = card ? t(WAY_KEY.card) : transfer ? t('pos.bank_transfer') : credit ? t('pos.partial_credit') : cod ? t('common.payment_methods.cash_on_delivery') : t('pos.cash');
  const en = card ? 'Card/Mada' : transfer ? 'Bank Transfer' : credit ? 'Credit/Partial' : cod ? 'Cash on Delivery' : 'Cash';
  if (credit || payState(total, paid) !== 'partial') return { ar, en };
  if (cod) return { ar: t('common.payment_methods.partial'), en: 'Partial' };
  return { ar: `${t('common.payment_methods.partial')} · ${ar}`, en: `Partial · ${en}` };
}
