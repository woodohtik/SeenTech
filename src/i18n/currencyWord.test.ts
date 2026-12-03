import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round5-2026-12-03-task.md, N1 and M5 (founder question 5):
// «﷼» is the Iranian rial sign and reads «ریال»; text with no room for the
// riyal symbol says the word -- «ريال», «SAR», «ریال». And a new tailoring
// order's notification called it an invoice.
const lang = (l: string) => JSON.parse(readFileSync(`src/i18n/locales/${l}.json`, 'utf8'));
const strings = (o: unknown, path = ''): [string, string][] =>
  typeof o === 'string' ? [[path, o]] : Object.entries(o as object).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));

describe('the currency in plain text', () => {
  it('no translation carries «﷼» or «ر.س» (the symbol itself is drawn, not typed)', () => {
    for (const l of ['ar', 'en', 'ur']) {
      const bad = strings(lang(l)).filter(([k, v]) => k !== 'common.currency_saudi_riyal' && /﷼|ر\.س/.test(v)).map(([k]) => k);
      expect(bad, l).toEqual([]);
    }
  });

  it('each language has its word', () => {
    expect(lang('ar').common.currency_word).toBe('ريال');
    expect(lang('en').common.currency_word).toBe('SAR');
    expect(lang('ur').common.currency_word).toBe('ریال');
  });

  it('a new order is not called an invoice', () => {
    expect(lang('ar').orders.notification_new_order_message).not.toContain('فاتورة');
    expect(lang('en').orders.notification_new_order_message).not.toMatch(/invoice/i);
    expect(lang('ur').orders.notification_new_order_message).not.toContain('انوائس');
  });
});
