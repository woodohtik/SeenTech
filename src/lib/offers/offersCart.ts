/**
 * seen-promotional-offers-task.md, phase 7: the offers on a cart or an order
 * in the browser -- the same engine the server runs (app_offers_apply), so
 * what the staff see is what is saved; the server works it out again and
 * its figure is the one kept. Exclusions are «بدون عرض» (question 5).
 */
import { computeOffers, inScope, type AppliedOffer, type Offer, type OfferLine } from '../../shared/offersEngine';

export interface CartOffers {
  /** Each line's share, in the lines' order. */
  lineDiscounts: number[];
  applied: AppliedOffer[];
  total: number;
  /** Offers that would apply but were removed, with what they would take off. */
  removed: AppliedOffer[];
  /** Offers one more piece away: «ضيف قطعة والثالثة مجاناً». */
  nudges: { id: string; name: string }[];
}

export const NO_OFFERS: CartOffers = { lineDiscounts: [], applied: [], total: 0, removed: [], nudges: [] };

export function cartOffers(lines: OfferLine[], offers: Offer[], excluded: ReadonlySet<string>): CartOffers {
  if (!offers.length || !lines.length) return { ...NO_OFFERS, lineDiscounts: lines.map(() => 0) };
  const kept = offers.filter((o) => !excluded.has(o.id));
  const res = computeOffers(lines, kept);
  const removedIds = offers.filter((o) => excluded.has(o.id));
  const removed = removedIds.length ? computeOffers(lines, removedIds).applied : [];
  const appliedIds = new Set(res.applied.map((a) => a.id));
  const nudges = kept
    .filter((o) => !appliedIds.has(o.id) && (o.kind === 'buy_x_get_y' || o.kind === 'bundle_price'))
    .filter((o) => {
      // One more of the cheapest piece in scope: would it apply then?
      const inside = lines.map((l, i) => ({ l, i })).filter(({ l }) => inScope(o.scope, l) && Number.isInteger(l.quantity) && l.quantity > 0);
      if (!inside.length) return false;
      const cheapest = inside.reduce((a, b) => (b.l.price < a.l.price ? b : a));
      const more = lines.map((l, i) => (i === cheapest.i ? { ...l, quantity: l.quantity + 1 } : l));
      return computeOffers(more, [o]).applied.length > 0;
    })
    .map((o) => ({ id: o.id, name: o.name }));
  return { lineDiscounts: res.lineDiscounts, applied: res.applied, total: res.total, removed, nudges };
}

type PriceLevelCustomer = { priceLevel?: string | null; price_level?: string | null } | null | undefined;
const isWholesale = (c: PriceLevelCustomer) => (c?.priceLevel ?? c?.price_level) === 'wholesale';

/** The till's cart as the engine sees it (as create_pos_sale builds it on the server). */
export function posOfferLines(
  cart: ReadonlyArray<{ type?: string; itemId?: string; price?: unknown; quantity?: unknown; garmentType?: string | null }>,
  catalog: ReadonlyArray<{ id: string; category_key?: string | null; is_service?: boolean | null }>,
  customer: PriceLevelCustomer,
): OfferLine[] {
  const wholesale = isWholesale(customer);
  return cart.map((c) => {
    const item = c.itemId ? catalog.find((x) => x.id === c.itemId) : undefined;
    const kind = !c.itemId ? (c.type === 'custom' ? 'tailoring' : 'product') : item?.is_service ? 'service' : 'product';
    return {
      kind, price: Number(c.price) || 0, quantity: Number(c.quantity) || 0,
      garmentType: c.garmentType ?? null, categoryKey: item?.category_key ?? null, itemId: c.itemId ?? null, wholesale,
    };
  });
}

/** A tailoring order's lines as the engine sees them (as create_tailoring_order builds them). */
export function orderOfferLines(
  items: ReadonlyArray<{ serviceId?: string | null; garmentType?: string | null; price?: unknown; quantity?: unknown }>,
  customer: PriceLevelCustomer,
): OfferLine[] {
  const wholesale = isWholesale(customer);
  return items.map((i) => ({
    kind: i.serviceId ? 'service' : 'tailoring', price: Number(i.price) || 0, quantity: Number(i.quantity) || 0,
    garmentType: i.garmentType ?? null, itemId: i.serviceId || null, wholesale,
  }));
}
