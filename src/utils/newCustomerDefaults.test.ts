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
    for (const file of ['src/components/Customers.tsx', 'src/components/orders/form/QuickAddCustomerModal.tsx']) {
      const src = readFileSync(file, 'utf8');
      expect(src, file).toContain('...NEW_CUSTOMER_STYLE');
      expect(src, file).not.toMatch(/collarType: 'classic'|cuffType: 'square'|pocketType: 'hidden'|chestStyle: 'plain'|shoulderStyle: 'plain'/);
    }
  });
});
