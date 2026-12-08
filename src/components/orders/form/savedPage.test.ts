import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * seen-remove-pos-mens-tailoring-task.md, phase 3: once saved, the page is no
 * longer «إنشاء طلب جديد». It is «حُفظ الطلب»: named so for a screen reader,
 * and no longer the order form for whatever looks for the form (the layout
 * guard, the golden paths that wait for the form to go).
 */
describe('the new order page once the order is saved', () => {
  const source = readFileSync('src/components/TailoringOrderForm.tsx', 'utf8');
  const section = source.slice(source.indexOf('<section aria-label='), source.indexOf('<OrderPageHeader saved='));

  it('is named «حُفظ الطلب», not «إنشاء طلب جديد»', () => {
    expect(section).toContain("aria-label={savedOrder ? t('orders.receipt_saved') : t('orders.create_new_order')}");
  });

  it('is not the order form any more', () => {
    expect(section).toContain("data-tailoring-order-form={savedOrder ? undefined : ''}");
    expect(section).toContain("data-order-saved={savedOrder ? '' : undefined}");
  });
});
