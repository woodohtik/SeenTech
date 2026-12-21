/**
 * seen-split-payment-task.md, phase 2 (a): one payment, part cash and part network. The staff type the cash
 * and the network is what is left of the amount; both are saved together by record_order_payment_split
 * (all or nothing). A part of zero is an ordinary payment of the other way.
 */
export type PartMethod = 'cash' | 'network' | 'bank_transfer';
export interface PaymentPart {
  method: PartMethod;
  amount: number;
  /** The order history's line for this part (the database writes what the screen gives it). */
  note?: string;
}

const CENT = 0.005;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** The cash (held between zero and the amount) and the network that makes up the rest, to the halala. */
export function splitParts(amount: number, cash: number): { cash: number; network: number } {
  const total = r2(Math.max(0, Number(amount) || 0));
  const c = Math.min(total, r2(Math.max(0, Number(cash) || 0)));
  return { cash: c, network: r2(total - c) };
}

/** What is sent: both parts, or one when the other is zero, or none when there is nothing to pay. */
export function partsToSend(amount: number, cash: number): PaymentPart[] {
  const { cash: c, network } = splitParts(amount, cash);
  const parts: PaymentPart[] = [];
  if (c > CENT) parts.push({ method: 'cash', amount: c });
  if (network > CENT) parts.push({ method: 'network', amount: network });
  return parts;
}

/** The order's own payment method: the larger part's; equal parts, cash (the founder's decision 3). */
export function mainMethod(parts: ReadonlyArray<Pick<PaymentPart, 'method' | 'amount'>>): PartMethod {
  let best: Pick<PaymentPart, 'method' | 'amount'> | undefined;
  for (const p of parts) {
    if (!best || p.amount > best.amount + CENT || (Math.abs(p.amount - best.amount) <= CENT && p.method === 'cash')) best = p;
  }
  return best?.method ?? 'cash';
}

/** A new order's deposit in parts, when «نقدي + شبكة» was chosen and both parts are above zero; otherwise none (one way). */
export function depositParts(paid: number, paidWith: string | null | undefined, paidCash: number): PaymentPart[] | undefined {
  if (paidWith !== 'split') return undefined;
  const parts = partsToSend(paid, paidCash);
  return parts.length > 1 ? parts : undefined;
}

/**
 * Phase 3: what the till's sale and a quote's deposit send. «نقدي + شبكة» (`split`): the larger part's way, and both
 * parts when both are above zero (one is zero: that one way, no parts). Any other way is sent as it is.
 */
export function wayAndParts<W extends string>(way: W | 'split', paid: number, cash: number): { method: Exclude<W, 'split'> | PartMethod; parts?: PaymentPart[] } {
  if (way !== 'split') return { method: way as Exclude<W, 'split'> };
  const parts = depositParts(paid, 'split', cash);
  return parts ? { method: mainMethod(parts), parts } : { method: mainMethod(partsToSend(paid, cash)) };
}
