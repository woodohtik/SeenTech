import { describe, it, expect } from 'vitest';
import i18next from 'i18next';
import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import ur from '../i18n/locales/ur.json';
import { planNameText, planFeatureText } from './planText';

// seen-live-audit-round3-2026-12-03-task.md N4 (founder question 4, default
// taken): the plans' names and features are stored in Arabic, so the Urdu
// subscription page read «الخطة الأساسية»، «إدارة العملاء»... The texts the
// platform shipped are shown translated; a text the platform wrote since
// stays as it is.
const tFor = async (lng: string) => {
  const i18n = i18next.createInstance();
  await i18n.init({ lng, resources: { ar: { translation: ar }, en: { translation: en }, ur: { translation: ur } } });
  return i18n.t.bind(i18n);
};

const SHIPPED_FEATURES = ['تجربة 14 يوم', 'عدد لا محدود من الفواتير', 'بدون ربط بطاقة', 'إدارة العملاء', 'إدارة الطلبات', 'دعم فني'];
const SHIPPED_NAMES = ['الباقة المجانية', 'الخطة الأساسية', 'الباقة الأساسية'];

describe('plan texts', () => {
  for (const lng of ['ur', 'en']) {
    it(`${lng}: the shipped names and features are translated`, async () => {
      const t = await tFor(lng);
      for (const f of SHIPPED_FEATURES) expect(planFeatureText(f, t), f).not.toMatch(/[؀-ۿ]*(ة|ي|ك)[؀-ۿ]*/);
      for (const n of SHIPPED_NAMES) expect(planNameText(n, t), n).not.toBe(n);
    });
  }
  it('ar: unchanged', async () => {
    const t = await tFor('ar');
    for (const f of SHIPPED_FEATURES) expect(planFeatureText(f, t)).toBe(f);
    expect(planNameText('الخطة الأساسية', t)).toBe('الخطة الأساسية');
  });
  it('a text the platform wrote since stays as it is', async () => {
    const t = await tFor('ur');
    expect(planFeatureText('ربط مع المتجر الإلكتروني', t)).toBe('ربط مع المتجر الإلكتروني');
    expect(planNameText('باقة المصانع', t)).toBe('باقة المصانع');
  });
});
