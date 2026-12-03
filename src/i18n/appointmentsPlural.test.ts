import { readFileSync } from 'node:fs';
import i18next from 'i18next';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round5-2026-12-03-task.md, N2: «1 Appointments Today» and
// «0 مواعيد اليوم». The dashboard's count reads by the language's plural rules.
const res = (l: string) => ({ translation: JSON.parse(readFileSync(`src/i18n/locales/${l}.json`, 'utf8')) });

describe('the appointments count', () => {
  it('reads right in English and Arabic', async () => {
    const i = i18next.createInstance();
    await i.init({ lng: 'en', resources: { en: res('en'), ar: res('ar') } });
    expect(i.t('dashboard.grid.measurements_desc', { count: 1 })).toBe('1 appointment today');
    expect(i.t('dashboard.grid.measurements_desc', { count: 3 })).toBe('3 appointments today');
    await i.changeLanguage('ar');
    expect(i.t('dashboard.grid.measurements_desc', { count: 0 })).toBe('ما فيه مواعيد اليوم');
    expect(i.t('dashboard.grid.measurements_desc', { count: 2 })).toBe('موعدين اليوم');
    expect(i.t('dashboard.grid.measurements_desc', { count: 5 })).toBe('5 مواعيد اليوم');
  });
});
