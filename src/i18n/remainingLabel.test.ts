import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round4-2026-12-03-task.md, N2: the order panel read
// «المتبقي::» -- the word carried a colon and the screen added another.
describe('orders.remaining_label', () => {
  it('carries no colon of its own in any language (the screens add one where they need it)', () => {
    for (const lang of ['ar', 'en', 'ur']) {
      const label = JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).orders.remaining_label as string;
      expect(label, lang).not.toMatch(/[:：]\s*$/);
    }
  });
});
