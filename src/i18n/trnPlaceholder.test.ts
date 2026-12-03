import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round4-2026-12-03-task.md, N1 and N9: «15 رقم يبدأ وينتهي بـ 3»
// showed as «رقم يبدأ وينتهي بـ 3 15» -- a right-to-left hint starting with a
// number puts the number at the far end. And the supplier's VAT field showed
// its label again as a hint, cut to «الرقم الضريبي (اختي».
const lang = (l: string) => JSON.parse(readFileSync(`src/i18n/locales/${l}.json`, 'utf8'));

describe('the VAT number hint', () => {
  it('does not start with a number in a right-to-left language', () => {
    for (const l of ['ar', 'ur']) expect(lang(l).common.trn_placeholder, l).not.toMatch(/^\s*\d/);
  });

  it('the supplier form shows the short hint, not its label again', () => {
    const src = readFileSync('src/components/Suppliers.tsx', 'utf8');
    expect(src).not.toContain("placeholder={t('procurement.tax_number'");
    expect(src).toContain("placeholder={t('common.trn_placeholder')}");
  });
});
