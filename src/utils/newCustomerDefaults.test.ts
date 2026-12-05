import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEW_CUSTOMER_STYLE } from './newCustomerDefaults';
import { stylePrefsOf } from './customerStylePrefs';

// seen-full-live-audit-2026-12-02-task.md, M11: «إضافة عميل» opened with
// «كلاسيك» already chosen (and the other style defaults under it); they were
// saved as the customer's preferences, and the next order said «تم تعبئة
// تفضيلات ...» for choices nobody made.
describe('a new customer has no style preferences until someone chooses', () => {
  it('the form starts with no style chosen', () => {
    expect(stylePrefsOf(NEW_CUSTOMER_STYLE)).toEqual({});
  });

  it('both customer forms start from it, with no style value of their own', () => {
    for (const file of ['src/components/customers/customerFormData.ts', 'src/components/orders/form/QuickAddCustomerModal.tsx']) {
      const src = readFileSync(file, 'utf8');
      expect(src, file).toContain('...NEW_CUSTOMER_STYLE');
      expect(src, file).not.toMatch(/collarType: 'classic'|cuffType: 'square'|pocketType: 'hidden'|chestStyle: 'plain'|shoulderStyle: 'plain'/);
    }
  });
});

// seen-measurements-default-view-fields-style-on-order-task.md, phase 2: a
// form that does not show the tailoring options (now the quick «عميل جديد» of
// the order page and the till; the customer page shows them again,
// seen-customer-page-style-prefs-home-tab-task.md) keeps the saved preferences.
import { withStylePrefsKept } from './customerStylePrefs';
describe('saving a customer keeps its preferences', () => {
  it('a renamed customer keeps the collar and the pocket its last order left', () => {
    const saved = { length: 150, collarType: 'mandarin', pocketType: 'visible' };
    const form = { length: 152, collarType: 'classic' };
    expect(withStylePrefsKept(form, saved)).toEqual({ length: 152, collarType: 'mandarin', pocketType: 'visible' });
  });
  it('a new customer has none, whatever the form held', () => {
    expect(withStylePrefsKept({ chest: 100, cuffType: 'square' }, undefined)).toEqual({ chest: 100 });
  });
  it('the measurements themselves, notes and the shop\'s own, are the form\'s', () => {
    const form = { neck: 40, custom: { c_abc: 12 }, notes: { neck: 'واسع' } };
    expect(withStylePrefsKept(form, { neck: 38 })).toEqual(form);
  });
});

// Found on production (2 Dec 2026): a new order line came with «لين», «أزرار»,
// «ظاهر» and «سادة» already chosen; the save then kept them as the customer's
// preferences. Founder: no option chosen in advance on the order either.
describe('a new order line has no tailoring option chosen in advance', () => {
  it('only what comes from the customer\'s own preferences is filled', () => {
    const src = readFileSync('src/components/TailoringOrderForm.tsx', 'utf8');
    const line = src.slice(src.indexOf('const newLine = useCallback(() => ({'), src.indexOf('}), [isLegacyVertical]);'));
    expect(line).not.toMatch(/closureType|closureVisibility|chestStyle|collarPadding|collarType|cuffType|pocketType/);
  });
});
