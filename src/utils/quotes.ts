import { computeTailoringTotals } from './tailoringOrder';
import type { TailoringTax } from './tailoringOrder';
import { localDateISO } from './localDate';

/**
 * A quote's options and totals (seen-open-verticals-task.md, shared item 3):
 * a line with option_key null is in every option; the others belong to one
 * («أ», «ب»). Each option is priced as the order will be (the one tax engine,
 * the shop's tailoring tax) -- the customer's link shows the server's figures.
 */
export interface QuoteLineLike { option_key: string | null; name?: string; quantity: number | string; price: number | string; discount_percent?: number | string | null }

/** A line's price less its quantity discount (as the server prices it). */
export function netPrice(l: { price: number | string; discount_percent?: number | string | null }): number {
  const d = Math.max(0, Math.min(100, Number(l.discount_percent) || 0));
  return Math.round((Number(l.price) || 0) * (1 - d / 100) * 100) / 100;
}

export function quoteOptionKeys(lines: readonly QuoteLineLike[]): string[] {
  return Array.from(new Set(lines.map((l) => l.option_key).filter((k): k is string => !!k))).sort((a, b) => a.localeCompare(b, 'ar'));
}

export function quoteOptionLines<L extends QuoteLineLike>(lines: readonly L[], key: string | null): L[] {
  return lines.filter((l) => l.option_key === null || l.option_key === key);
}

export function quoteOptionTotals(lines: readonly QuoteLineLike[], tax: TailoringTax): { key: string | null; subtotal: number; vat: number; total: number }[] {
  const keys = quoteOptionKeys(lines);
  const of = (key: string | null) => {
    const t = computeTailoringTotals(quoteOptionLines(lines, key).map((l) => ({ ...l, price: netPrice(l) })), 0, tax);
    return { key, subtotal: t.subtotal, vat: t.vat, total: t.total };
  };
  return keys.length ? keys.map(of) : [of(null)];
}

export function depositFor(total: number, percent: number): number {
  return Math.round(((Number(total) || 0) * (Number(percent) || 0)) / 100 * 100) / 100;
}

/** A new quote is valid for a week, counted in the shop's own days. */
export function defaultQuoteValidUntil(now: Date = new Date()): string {
  return localDateISO(new Date(now.getTime() + 7 * 86400000));
}

export function quoteLink(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/q/${token}`;
}

export function quoteWhatsAppMessage(t: (k: string, o?: Record<string, unknown>) => string, shop: string, number: number, link: string): string {
  return t('quotes.whatsapp', { shop, n: number, link });
}
