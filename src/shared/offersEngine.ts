/**
 * seen-promotional-offers-task.md -- the promotional offers engine (phase 1).
 *
 * A pure function, the same rules to the halala in two places:
 *   - here (the order form and the till show what the customer will pay);
 *   - the database: public.app_offers_apply() (the server's figures are the
 *     truth: create_pos_sale and create_tailoring_order call it).
 * src/shared/offersEngineCases.json is the truth table both are tested on.
 *
 * Amounts are in the shop's own price format (with or without VAT, as its
 * prices are); the tax engine takes each line's share off the line's amount.
 *
 * Rules (the task's section 3):
 *  1. The offers apply in the shop's order; a piece takes part in one offer
 *     only (founder question 3). An offer on the whole order (kind 5) is
 *     worked out last, on the lines' amounts after the other offers.
 *  2. A line sold by length (a fractional quantity) takes no part in the
 *     offers that count pieces (kinds 1 and 4). A wholesale line takes part
 *     in none (question 6).
 *  3. Kind 1 (buy X, get Y free or at a percentage off): the pieces from the
 *     dearest to the cheapest; groups = pieces / (X + Y), whole only, capped
 *     by the offer's most uses per invoice; the cheapest groups x Y pieces
 *     are the reward (question 2), the dearest groups x X pieces are paid; the
 *     ones in between stay out at full price. With a reward scope (a ghutra
 *     with three thobes): the paid pieces come from the scope, the reward
 *     pieces are the cheapest of the reward scope.
 *  4. Kind 2 (quantity tiers): the highest tier the pieces reach, its
 *     percentage on all of them.
 *  5. Kind 3 (scope discount): a percentage, or an amount off each piece.
 *  6. Kind 4 (bundle price): as kind 1, every N pieces a bundle; the discount
 *     is what they cost less the bundle price (none when it is not less).
 *  7. Kind 5 (order threshold): when the lines in scope reach the minimum
 *     after the other offers, an amount or a percentage off them.
 *  8. An offer's discount is shared over the pieces that took part, by their
 *     amounts, each share rounded to the halala, the remainder to the
 *     largest (first in the order of the lines) -- like the tax engine's rule 3.
 *  9. An offer that would bring any line to zero or below does not apply.
 * R() rounds half away from zero to the halala, like PostgreSQL's round().
 */
import { round2 } from './taxEngine';

export type OfferKind = 'buy_x_get_y' | 'quantity_tiers' | 'scope_discount' | 'bundle_price' | 'order_threshold';
export type ScopeKind = 'tailoring' | 'products' | 'services' | 'all';
export type LineKind = 'tailoring' | 'product' | 'service';

export interface OfferScope {
  kind: ScopeKind;
  /** Tailoring: one kind of piece, written as the shop writes it (matched after normalizing). */
  garmentType?: string | null;
  /** Products: one category (category_key). */
  categoryKey?: string | null;
  /** Products or services: these items only. */
  itemIds?: string[] | null;
}

export interface Offer {
  id: string;
  name: string;
  kind: OfferKind;
  scope: OfferScope;
  /** Kind 1. */
  buyQty?: number | null;
  getQty?: number | null;
  /** Kind 1: the reward's percentage off (100 = free). */
  getPercent?: number | null;
  rewardScope?: OfferScope | null;
  /** Kind 2. */
  tiers?: { minQty: number; percent: number }[] | null;
  /** Kinds 3 and 5: 'percent' or 'amount' (kind 3: an amount off each piece). */
  mode?: 'percent' | 'amount' | null;
  value?: number | null;
  /** Kind 4. */
  bundleQty?: number | null;
  bundlePrice?: number | null;
  /** Kind 5. */
  minAmount?: number | null;
  /** Most times per invoice (kinds 1 and 4); none = no limit. */
  maxUses?: number | null;
  licenseNo?: string | null;
}

export interface OfferLine {
  kind: LineKind;
  price: number;
  quantity: number;
  garmentType?: string | null;
  categoryKey?: string | null;
  itemId?: string | null;
  wholesale?: boolean | null;
}

export interface AppliedOffer {
  id: string;
  name: string;
  kind: OfferKind;
  amount: number;
  licenseNo: string | null;
}

export interface OffersResult {
  applied: AppliedOffer[];
  /** Each input line's share of all the offers, in the input's order. */
  lineDiscounts: number[];
  /** The first offer that gave each line a share (null: none). */
  lineOfferIds: (string | null)[];
  total: number;
}

/** A kind of piece as the shop wrote it, compared after this (Arabic letter forms, marks, spaces, case). */
export function normalizeGarmentType(s: string | null | undefined): string {
  return String(s ?? '')
    .normalize('NFKC')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function inScope(scope: OfferScope | null | undefined, line: OfferLine): boolean {
  if (!scope || line.wholesale) return false;
  switch (scope.kind) {
    case 'all': return true;
    case 'tailoring':
      if (line.kind !== 'tailoring') return false;
      return !scope.garmentType || normalizeGarmentType(scope.garmentType) === normalizeGarmentType(line.garmentType);
    case 'products':
      if (line.kind !== 'product') return false;
      if (scope.itemIds && scope.itemIds.length) return !!line.itemId && scope.itemIds.includes(line.itemId);
      return !scope.categoryKey || scope.categoryKey === line.categoryKey;
    case 'services':
      if (line.kind !== 'service') return false;
      return !scope.itemIds || !scope.itemIds.length || (!!line.itemId && scope.itemIds.includes(line.itemId));
    default: return false;
  }
}

/** A piece (or, for a line sold by length, the whole line). */
interface Unit { line: number; idx: number; amount: number; qty: number; whole: boolean }

const isWhole = (q: number) => Number.isInteger(q) && q > 0;
const byPriceDesc = (a: Unit, b: Unit) => b.amount - a.amount || a.line - b.line || a.idx - b.idx;
const byLine = (a: Unit, b: Unit) => a.line - b.line || a.idx - b.idx;
const pct = (x: unknown) => Math.min(Math.max(Number(x) || 0, 0), 100);

/** Shares a discount over the units by their amounts (rule 8). */
function share(discount: number, units: Unit[], amountOf: (u: Unit) => number): number[] {
  const ordered = [...units].sort(byLine);
  const total = ordered.reduce((s, u) => round2(s + amountOf(u)), 0);
  const shares = ordered.map((u) => (total > 0 ? round2((discount * amountOf(u)) / total) : 0));
  if (ordered.length) {
    const remainder = round2(discount - shares.reduce((s, x) => round2(s + x), 0));
    let largest = 0;
    ordered.forEach((u, i) => { if (amountOf(u) > amountOf(ordered[largest])) largest = i; });
    shares[largest] = round2(shares[largest] + remainder);
  }
  // Back in the units' given order.
  return units.map((u) => shares[ordered.indexOf(u)]);
}

export function computeOffers(lines: OfferLine[], offers: Offer[]): OffersResult {
  const lineAmount = lines.map((l) => round2((Number(l.price) || 0) * (Number(l.quantity) || 0)));
  const units: Unit[] = [];
  lines.forEach((l, i) => {
    const q = Number(l.quantity) || 0;
    if (q <= 0) return;
    if (isWhole(q)) for (let k = 0; k < q; k++) units.push({ line: i, idx: k, amount: round2(Number(l.price) || 0), qty: 1, whole: true });
    else units.push({ line: i, idx: 0, amount: lineAmount[i], qty: q, whole: false });
  });
  const taken = new Set<Unit>();
  const lineDiscounts = lines.map(() => 0);
  const lineOfferIds: (string | null)[] = lines.map(() => null);
  const applied: AppliedOffer[] = [];

  /** Adds an offer's shares when no line goes to zero (rule 9); false when it does not apply. */
  const commit = (offer: Offer, discount: number, participants: Unit[], amountOf: (u: Unit) => number): boolean => {
    discount = round2(discount);
    if (discount <= 0 || !participants.length) return false;
    const shares = share(discount, participants, amountOf);
    const next = [...lineDiscounts];
    participants.forEach((u, i) => { next[u.line] = round2(next[u.line] + shares[i]); });
    if (next.some((d, i) => d > 0 && round2(lineAmount[i] - d) <= 0)) return false;
    next.forEach((d, i) => { if (d > lineDiscounts[i] && lineOfferIds[i] === null) lineOfferIds[i] = offer.id; lineDiscounts[i] = d; });
    participants.forEach((u) => taken.add(u));
    applied.push({ id: offer.id, name: offer.name, kind: offer.kind, amount: discount, licenseNo: offer.licenseNo ?? null });
    return true;
  };

  const free = (scope: OfferScope | null | undefined) => units.filter((u) => !taken.has(u) && inScope(scope, lines[u.line]));
  const ordered = [...offers.filter((o) => o.kind !== 'order_threshold'), ...offers.filter((o) => o.kind === 'order_threshold')];

  for (const offer of ordered) {
    const cap = offer.maxUses && offer.maxUses > 0 ? Math.floor(offer.maxUses) : Infinity;
    switch (offer.kind) {
      case 'buy_x_get_y': {
        const x = Math.floor(Number(offer.buyQty) || 0);
        const y = Math.floor(Number(offer.getQty) || 0);
        const off = pct(offer.getPercent ?? 100);
        if (x < 1 || y < 1 || off <= 0) break;
        let paid: Unit[]; let reward: Unit[];
        if (offer.rewardScope) {
          const buy = free(offer.scope).filter((u) => u.whole).sort(byPriceDesc);
          const groupsByBuy = Math.floor(buy.length / x);
          const candidates = free(offer.rewardScope).filter((u) => u.whole && !buy.slice(0, groupsByBuy * x).includes(u)).sort(byPriceDesc);
          const groups = Math.min(groupsByBuy, Math.floor(candidates.length / y), cap);
          if (groups < 1) break;
          paid = buy.slice(0, groups * x);
          reward = candidates.slice(candidates.length - groups * y);
        } else {
          const pieces = free(offer.scope).filter((u) => u.whole).sort(byPriceDesc);
          const groups = Math.min(Math.floor(pieces.length / (x + y)), cap);
          if (groups < 1) break;
          paid = pieces.slice(0, groups * x);
          reward = pieces.slice(pieces.length - groups * y);
        }
        const discount = reward.reduce((s, u) => round2(s + round2((u.amount * off) / 100)), 0);
        commit(offer, discount, [...paid, ...reward], (u) => u.amount);
        break;
      }
      case 'quantity_tiers': {
        const pieces = free(offer.scope);
        const count = pieces.reduce((s, u) => s + u.qty, 0);
        const tier = [...(offer.tiers || [])].filter((t) => count >= Number(t.minQty)).sort((a, b) => Number(b.minQty) - Number(a.minQty))[0];
        if (!tier) break;
        const amount = pieces.reduce((s, u) => round2(s + u.amount), 0);
        commit(offer, round2((amount * pct(tier.percent)) / 100), pieces, (u) => u.amount);
        break;
      }
      case 'scope_discount': {
        const pieces = free(offer.scope);
        const value = Math.max(Number(offer.value) || 0, 0);
        const amount = pieces.reduce((s, u) => round2(s + u.amount), 0);
        const discount = offer.mode === 'amount'
          ? round2(value * pieces.reduce((s, u) => s + u.qty, 0))
          : round2((amount * pct(value)) / 100);
        commit(offer, discount, pieces, (u) => u.amount);
        break;
      }
      case 'bundle_price': {
        const n = Math.floor(Number(offer.bundleQty) || 0);
        const price = round2(Number(offer.bundlePrice) || 0);
        if (n < 1 || price <= 0) break;
        const pieces = free(offer.scope).filter((u) => u.whole).sort(byPriceDesc);
        const groups = Math.min(Math.floor(pieces.length / n), cap);
        let discount = 0; const parts: Unit[] = [];
        for (let g = 0; g < groups; g++) {
          const group = pieces.slice(g * n, g * n + n);
          const saving = round2(group.reduce((s, u) => round2(s + u.amount), 0) - price);
          if (saving > 0) { discount = round2(discount + saving); parts.push(...group); }
        }
        commit(offer, discount, parts, (u) => u.amount);
        break;
      }
      case 'order_threshold': {
        // On the lines in scope, after the other offers (rule 7): one part per line, its amount after them.
        const parts: Unit[] = lines
          .map((l, i) => ({ line: i, idx: 0, amount: round2(lineAmount[i] - lineDiscounts[i]), qty: Number(l.quantity) || 0, whole: false }))
          .filter((u) => u.qty > 0 && inScope(offer.scope, lines[u.line]));
        const amount = parts.reduce((s, u) => round2(s + u.amount), 0);
        if (amount <= 0 || amount < Math.max(Number(offer.minAmount) || 0, 0)) break;
        const value = Math.max(Number(offer.value) || 0, 0);
        const discount = offer.mode === 'amount' ? Math.min(round2(value), amount) : round2((amount * pct(value)) / 100);
        // One order offer per invoice: the first that applies.
        if (commit(offer, discount, parts, (u) => u.amount)) return finish();
        break;
      }
    }
  }
  return finish();

  function finish(): OffersResult {
    return { applied, lineDiscounts, lineOfferIds, total: applied.reduce((s, a) => round2(s + a.amount), 0) };
  }
}
