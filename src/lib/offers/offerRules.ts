/**
 * seen-promotional-offers-task.md, phase 6: an offer as the settings screen
 * keeps it (a row of public.offers), and what the screen says about it --
 * its status, a readable description, the live example, the checks (founder
 * question 13), and the ready-made templates. No network here.
 */
import { computeOffers, type Offer, type OfferKind, type OfferScope } from '../../shared/offersEngine';
import { round2 } from '../../shared/taxEngine';

export interface OfferRule {
  scope: OfferScope;
  buyQty?: number;
  getQty?: number;
  getPercent?: number;
  rewardScope?: OfferScope | null;
  tiers?: { minQty: number; percent: number }[];
  mode?: 'percent' | 'amount';
  value?: number;
  bundleQty?: number;
  bundlePrice?: number;
  minAmount?: number;
  maxUses?: number | null;
}

export interface OfferRow {
  id: string;
  tenant_id: string;
  name_ar: string;
  name_en: string | null;
  name_ur: string | null;
  kind: OfferKind;
  rule: OfferRule;
  starts_on: string;
  ends_on: string | null;
  branch_ids: string[] | null;
  license_no: string | null;
  is_active: boolean;
  sort: number;
}

export type OfferDraft = Omit<OfferRow, 'id' | 'tenant_id' | 'sort'>;
export type OfferStatus = 'active' | 'scheduled' | 'ended' | 'paused';

/** Today in the shop's days (Saudi time), as YYYY-MM-DD. */
export function shopToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function offerStatus(o: Pick<OfferRow, 'is_active' | 'starts_on' | 'ends_on'>, today: string = shopToday()): OfferStatus {
  if (!o.is_active) return 'paused';
  if (today < o.starts_on) return 'scheduled';
  if (o.ends_on && o.ends_on < today) return 'ended';
  return 'active';
}

/** The row in the engine's shape (what app_offer_json gives on the server). */
export function rowToOffer(o: Pick<OfferRow, 'id' | 'name_ar' | 'kind' | 'rule' | 'license_no'>): Offer {
  return { ...o.rule, id: o.id, name: o.name_ar, kind: o.kind, licenseNo: o.license_no?.trim() || null } as Offer;
}

/** The name in the reader's language, the Arabic one when there is none. */
export function offerName(o: Pick<OfferRow, 'name_ar' | 'name_en' | 'name_ur'>, lang: string): string {
  const own = lang.startsWith('en') ? o.name_en : lang.startsWith('ur') ? o.name_ur : null;
  return own?.trim() || o.name_ar;
}

const whole = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 1;
const between = (n: unknown, lo: number, hi: number) => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi;

/** The checks the database also makes (app_offers_rule_ok); error keys under settings_page.offers.errors. */
export function validateOffer(d: OfferDraft): string[] {
  const e: string[] = [];
  const r = d.rule;
  if (!d.name_ar.trim()) e.push('name');
  if (!d.starts_on) e.push('start');
  if (d.ends_on && d.starts_on && d.ends_on < d.starts_on) e.push('dates');
  if (r.maxUses != null && !whole(r.maxUses)) e.push('max_uses');
  switch (d.kind) {
    case 'buy_x_get_y':
      if (!whole(r.buyQty) || !whole(r.getQty) || r.buyQty! > 50 || r.getQty! > 50) e.push('whole');
      if (!between(r.getPercent, 1, 100)) e.push('get_percent');
      break;
    case 'quantity_tiers':
      if (!r.tiers?.length || r.tiers.length > 10) e.push('tiers');
      else if (r.tiers.some((t) => !(typeof t.minQty === 'number' && t.minQty >= 2) || !between(t.percent, 1, 90))) e.push('tiers');
      break;
    case 'scope_discount':
      if (r.mode === 'amount' ? !(Number(r.value) > 0) : !between(r.value, 1, 90)) e.push(r.mode === 'amount' ? 'amount' : 'percent');
      break;
    case 'bundle_price':
      if (!whole(r.bundleQty) || r.bundleQty! < 2 || r.bundleQty! > 50) e.push('bundle_qty');
      if (!(Number(r.bundlePrice) > 0)) e.push('bundle_price');
      break;
    case 'order_threshold':
      if (!(Number(r.minAmount) > 0)) e.push('min_amount');
      if (r.mode === 'amount' ? !(Number(r.value) > 0) : !between(r.value, 1, 90)) e.push(r.mode === 'amount' ? 'amount' : 'percent');
      else if (r.mode === 'amount' && Number(r.value) >= Number(r.minAmount)) e.push('amount_below_min');
      break;
  }
  return e;
}

/** The live example under the form: «3 pieces x 150 = 450. The customer pays 300». */
export function offerExample(d: OfferDraft, price = 150): { count: number; price: number; before: number; after: number } | null {
  const r = d.rule;
  let count = 3;
  let unit = price;
  if (d.kind === 'buy_x_get_y') count = (r.buyQty || 0) + (r.getQty || 0);
  else if (d.kind === 'quantity_tiers') count = Math.min(...(r.tiers?.map((t) => t.minQty) ?? [3]));
  else if (d.kind === 'bundle_price') count = r.bundleQty || 0;
  else if (d.kind === 'order_threshold') { count = 1; unit = Math.max(Number(r.minAmount) || 0, price); }
  if (!(count >= 1) || !Number.isFinite(count) || count > 50 || validateOffer({ ...d, name_ar: 'x', starts_on: d.starts_on || '2000-01-01' }).length) return null;
  const kind = r.scope.kind === 'tailoring' ? 'tailoring' : r.scope.kind === 'services' ? 'service' : 'product';
  const line = { kind, price: unit, quantity: count, garmentType: r.scope.garmentType ?? null, categoryKey: r.scope.categoryKey ?? null, itemId: r.scope.itemIds?.[0] ?? null } as const;
  const lines = [line];
  if (r.rewardScope && d.kind === 'buy_x_get_y') {
    const rk = r.rewardScope.kind === 'tailoring' ? 'tailoring' : r.rewardScope.kind === 'services' ? 'service' : 'product';
    lines[0] = { ...line, quantity: r.buyQty || 1 };
    lines.push({ kind: rk, price: unit, quantity: r.getQty || 1, garmentType: r.rewardScope.garmentType ?? null, categoryKey: r.rewardScope.categoryKey ?? null, itemId: r.rewardScope.itemIds?.[0] ?? null } as never);
  }
  const res = computeOffers(lines as never, [{ ...rowToOffer({ id: 'example', name_ar: 'x', kind: d.kind, rule: r, license_no: null }) }]);
  const before = round2(lines.reduce((s, l) => s + l.price * l.quantity, 0));
  return { count: lines.reduce((s, l) => s + l.quantity, 0), price: unit, before, after: round2(before - res.total) };
}

export type OfferTemplateKey = 'tailor_third_free' | 'buy_third_free' | 'second_half' | 'quantity' | 'seasonal' | 'bundle' | 'order';

/** The ready-made starts of «عرض جديد» (the task's section 6). */
export const OFFER_TEMPLATES: { key: OfferTemplateKey; kind: OfferKind; rule: OfferRule }[] = [
  { key: 'tailor_third_free', kind: 'buy_x_get_y', rule: { scope: { kind: 'tailoring' }, buyQty: 2, getQty: 1, getPercent: 100 } },
  { key: 'buy_third_free', kind: 'buy_x_get_y', rule: { scope: { kind: 'products' }, buyQty: 2, getQty: 1, getPercent: 100 } },
  { key: 'second_half', kind: 'buy_x_get_y', rule: { scope: { kind: 'products' }, buyQty: 1, getQty: 1, getPercent: 50 } },
  { key: 'quantity', kind: 'quantity_tiers', rule: { scope: { kind: 'all' }, tiers: [{ minQty: 3, percent: 10 }, { minQty: 5, percent: 15 }] } },
  { key: 'seasonal', kind: 'scope_discount', rule: { scope: { kind: 'all' }, mode: 'percent', value: 10 } },
  { key: 'bundle', kind: 'bundle_price', rule: { scope: { kind: 'tailoring' }, bundleQty: 3, bundlePrice: 400 } },
  { key: 'order', kind: 'order_threshold', rule: { scope: { kind: 'all' }, minAmount: 1000, mode: 'amount', value: 100 } },
];

/** A ready-made start: the template's rule, its name, from today, open-ended. */
export function draftFromTemplate(key: OfferTemplateKey, name: string, today: string = shopToday()): OfferDraft {
  const tpl = OFFER_TEMPLATES.find((x) => x.key === key)!;
  return {
    name_ar: name, name_en: null, name_ur: null, kind: tpl.kind, rule: JSON.parse(JSON.stringify(tpl.rule)),
    starts_on: today, ends_on: null, branch_ids: null, license_no: null, is_active: true,
  };
}

/** The values for the description (settings_page.offers.describe.<kind>, with the scope's own text). */
export function describeParams(o: Pick<OfferRow, 'kind' | 'rule'>): Record<string, string | number> {
  const r = o.rule;
  switch (o.kind) {
    case 'buy_x_get_y': return { buy: r.buyQty ?? 0, get: r.getQty ?? 0, percent: r.getPercent ?? 100 };
    case 'quantity_tiers': return { tiers: (r.tiers ?? []).map((t) => `${t.minQty}+ → ${t.percent}%`).join('، ') };
    case 'scope_discount': return { value: r.value ?? 0 };
    case 'bundle_price': return { count: r.bundleQty ?? 0, price: r.bundlePrice ?? 0 };
    case 'order_threshold': return { min: r.minAmount ?? 0, value: r.value ?? 0 };
  }
}

/** Which description to use: buy X get Y free or at a percentage; a percent or an amount. */
export function describeKey(o: Pick<OfferRow, 'kind' | 'rule'>): string {
  const r = o.rule;
  if (o.kind === 'buy_x_get_y') return (r.getPercent ?? 100) >= 100 ? 'buy_x_get_y_free' : 'buy_x_get_y_percent';
  if (o.kind === 'scope_discount' || o.kind === 'order_threshold') return `${o.kind}_${r.mode === 'amount' ? 'amount' : 'percent'}`;
  return o.kind;
}
