import { describe, expect, it } from 'vitest';
import { quoteHtml } from './quoteDocument';

// seen-open-verticals-task.md, shared item 3: the quote's print (PDF), with the shop's name and logo.
const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k);

describe('quoteHtml', () => {
  const doc = quoteHtml(t, {
    shopName: 'محل <الكنب>', logoUrl: 'https://x/logo.png', number: 3, customerName: 'عميل', date: '2026-11-28', validUntil: '2026-12-05',
    depositPercent: 30, notes: null, locale: 'ar',
    common: [{ name: 'توصيل', quantity: 1, price: 100 }],
    options: [{ key: 'أ', lines: [{ name: 'كنب مخمل', quantity: 1, price: 2000 }], total: 2100 }, { key: 'ب', lines: [{ name: 'كنب جلد', quantity: 1, price: 3000 }], total: 3100 }],
  });
  it('the shop (escaped) and its logo, the number and the customer', () => {
    expect(doc).toContain('محل &lt;الكنب&gt;');
    expect(doc).toContain('<img src="https://x/logo.png"');
    expect(doc).toContain('quotes.print.number:3');
  });
  it('each option with its lines and total, and the lines every option has', () => {
    expect(doc).toContain('quotes.print.option:أ');
    expect(doc).toContain('كنب جلد');
    expect(doc).toContain('توصيل');
    expect(doc).toContain('3,100.00');
    expect(doc).not.toContain('<script');
  });
});
