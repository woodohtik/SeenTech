import { describe, expect, it } from 'vitest';
import { depositFor, quoteLink, quoteOptionKeys, quoteOptionLines, quoteOptionTotals, quoteWhatsAppMessage } from './quotes';

// seen-open-verticals-task.md, shared item 3: a quote's options and totals,
// as the order will price them.
const noTax = { enabled: false, taxType: 'exclusive', vatRatePercentage: 15 } as any;
const vat = { enabled: true, taxType: 'exclusive', vatRatePercentage: 15 } as any;
const lines = [
  { option_key: null, name: 'توصيل', quantity: 1, price: 100 },
  { option_key: 'ب', name: 'كنب جلد', quantity: 1, price: 3000 },
  { option_key: 'أ', name: 'كنب مخمل', quantity: 1, price: 2000 },
];

describe('quote options', () => {
  it('the option keys, in order', () => expect(quoteOptionKeys(lines)).toEqual(['أ', 'ب']));
  it("an option's lines: every option's and its own", () => expect(quoteOptionLines(lines, 'أ').map((l) => l.name)).toEqual(['توصيل', 'كنب مخمل']));
  it('each total, as the order prices it (no tax, and 15% exclusive)', () => {
    expect(quoteOptionTotals(lines, noTax).map((o) => [o.key, o.total])).toEqual([['أ', 2100], ['ب', 3100]]);
    expect(quoteOptionTotals(lines, vat).map((o) => o.total)).toEqual([2415, 3565]);
  });
  it('no options: one total of every line', () => {
    expect(quoteOptionTotals([lines[0]], noTax)).toEqual([{ key: null, subtotal: 100, vat: 0, total: 100 }]);
  });
  it('the deposit: the percent of the total, to the halala', () => expect(depositFor(3565, 30)).toBe(1069.5));
});

describe('sending', () => {
  it("the customer's link", () => expect(quoteLink('https://www.seentech.io', 'abc')).toBe('https://www.seentech.io/q/abc'));
  it('the WhatsApp message carries the shop, the number and the link', () => {
    const t = (k: string, o?: any) => `${k}:${o.shop}|${o.n}|${o.link}`;
    expect(quoteWhatsAppMessage(t, 'محل', 7, 'https://x/q/1')).toBe('quotes.whatsapp:محل|7|https://x/q/1');
  });
});
