/**
 * seen-promotional-offers-task.md, phase 8: the offers on a printed invoice.
 * Each offer is a row in the totals with its name, its licence number when
 * it has one, and its amount before VAT -- the lines' own offer shares
 * (allocateInvoiceLines) split between the offers by what each took off.
 * Like the discount row, it explains the figures; the subtotal is already
 * after it.
 */
export interface InvoiceOffer {
  name: string;
  /** What the offer took off, as the order keeps it (applied_offers[].amount). */
  amount: number;
  licenseNo?: string | null;
}

export interface InvoiceOfferRow {
  name: string;
  licenseNo: string | null;
  /** Before VAT. */
  net: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function invoiceOfferRows(offers: ReadonlyArray<InvoiceOffer> | null | undefined, offerNet: number): InvoiceOfferRow[] {
  const list = (offers ?? []).filter((o) => o && Number(o.amount) > 0);
  const net = round2(Math.max(0, offerNet || 0));
  if (!list.length || net <= 0) return [];
  const sum = list.reduce((s, o) => s + Number(o.amount), 0);
  let left = net;
  return list.map((o, i) => {
    const share = i === list.length - 1 ? left : round2((net * Number(o.amount)) / sum);
    left = round2(left - share);
    return { name: o.name, licenseNo: o.licenseNo || null, net: share };
  });
}

/** The offers of an order as kept in applied_offers (a snapshot); anything else: none. */
export function offersFromSnapshot(applied: unknown): InvoiceOffer[] {
  if (!Array.isArray(applied)) return [];
  return applied
    .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
    .map((a) => ({ name: String(a.name ?? ''), amount: Number(a.amount) || 0, licenseNo: (a.licenseNo as string | null | undefined) ?? null }))
    .filter((a) => a.name && a.amount > 0);
}

/**
 * Gives each printed line its offer share from the order's own lines
 * (order_items.offer_discount), matched by name, quantity and price in
 * order -- an invoice's lines are kept apart from the order's rows, and
 * the rows have no line number. A line with no match keeps none.
 */
export function attachOfferShares<T extends { name?: string; garmentType?: string; quantity?: unknown; price?: unknown; unitPrice?: unknown }>(
  items: T[],
  rows: ReadonlyArray<{ name?: string | null; garment_type?: string | null; quantity?: unknown; price?: unknown; offer_discount?: unknown }>,
): (T & { offerDiscount?: number })[] {
  const left = rows.filter((r) => Number(r.offer_discount) > 0).map((r) => ({ ...r, used: false }));
  if (!left.length) return items;
  const same = (a: unknown, b: unknown) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;
  return items.map((item) => {
    const names = [item.name, item.garmentType].filter(Boolean);
    const match = left.find((r) => !r.used && same(r.quantity, item.quantity) && same(r.price, item.price ?? item.unitPrice)
      && (names.includes(r.name ?? undefined) || names.includes(r.garment_type ?? undefined)));
    if (!match) return item;
    match.used = true;
    return { ...item, offerDiscount: Number(match.offer_discount) };
  });
}
