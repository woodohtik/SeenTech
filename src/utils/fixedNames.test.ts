import { describe, it, expect } from 'vitest';
import i18next from 'i18next';
import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import ur from '../i18n/locales/ur.json';
import { categoryDisplayLabel, customerDisplayName, branchDisplayName } from './fixedNames';

// seen-live-audit-round3-2026-12-03-task.md N2 (founder question 4, default
// taken): names the system wrote itself (the standard categories, the default
// branch, the walk-in customer) are stored in Arabic and showed in Arabic in
// the Urdu interface. They are shown translated; a name the shop typed or
// changed stays as it is.
const tFor = async (lng: string) => {
  const i18n = i18next.createInstance();
  await i18n.init({ lng, resources: { ar: { translation: ar }, en: { translation: en }, ur: { translation: ur } } });
  return i18n.t.bind(i18n);
};

describe('standard categories', () => {
  it('a standard category is shown in Urdu', async () => {
    const t = await tFor('ur');
    for (const [key, label] of [['fabric', 'أقمشة'], ['accessories', 'إكسسوارات'], ['thread', 'خيوط'], ['button', 'أزرار'], ['lining', 'بطانات'], ['ready_made', 'جاهز']]) {
      const shown = categoryDisplayLabel({ category_key: key, label_ar: label, is_custom: false }, t);
      expect(shown, key).not.toBe(label);
      expect(shown, key).not.toMatch(/^categories\./);
    }
  });
  it('a standard category the shop renamed keeps its name', async () => {
    expect(categoryDisplayLabel({ category_key: 'fabric', label_ar: 'أقمشة صيفية', is_custom: false }, await tFor('ur'))).toBe('أقمشة صيفية');
  });
  it('a category the shop added keeps its name', async () => {
    expect(categoryDisplayLabel({ category_key: 'silk', label_ar: 'حرير', is_custom: true }, await tFor('en'))).toBe('حرير');
  });
  it('Arabic shows the stored Arabic', async () => {
    expect(categoryDisplayLabel({ category_key: 'thread', label_ar: 'خيوط', is_custom: false }, await tFor('ar'))).toBe('خيوط');
  });
});

describe('the walk-in customer', () => {
  it('the stored walk-in name is shown in the reader\'s language', async () => {
    const t = await tFor('ur');
    expect(customerDisplayName('عميل نقدي', t)).toBe(ur.pos.walk_in_customer);
    expect(customerDisplayName('عميل نقدي / Guest Customer', t)).toBe(ur.pos.walk_in_customer);
    expect(customerDisplayName('', t)).toBe(ur.pos.walk_in_customer);
  });
  it('a real customer keeps the name', async () => {
    expect(customerDisplayName('محمد', await tFor('ur'))).toBe('محمد');
  });
});

describe('the default branch', () => {
  it('«المعرض الرئيسي» is shown in Urdu and English', async () => {
    expect(branchDisplayName('المعرض الرئيسي', await tFor('ur'))).not.toBe('المعرض الرئيسي');
    expect(branchDisplayName('المعرض الرئيسي', await tFor('en'))).toBe(en.branches_fixed.default_branch);
  });
  it('Arabic keeps the stored name, whichever it was', async () => {
    expect(branchDisplayName('المعرض الرئيسي', await tFor('ar'))).toBe('المعرض الرئيسي');
  });
  it('a branch the shop named keeps its name', async () => {
    expect(branchDisplayName('فرع العليا', await tFor('ur'))).toBe('فرع العليا');
  });
});
