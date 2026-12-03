import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round3-2026-12-03-task.md T4: at 390 the customers' sort
// menu (130px beside the filters button) showed «الأحدث تسجيلاً» cut off.
// The choices are short enough to read whole in that width.
describe('the customers sort choices', () => {
  for (const lang of ['ar', 'en', 'ur']) {
    it(`${lang}: each fits a phone-width menu`, () => {
      const c = JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).customers;
      for (const k of ['sort_recent', 'sort_oldest', 'sort_name', 'sort_highest_debt']) {
        expect((c[k] as string).length, `${k} = ${c[k]}`).toBeLessThanOrEqual(15);
      }
    });
  }
});
