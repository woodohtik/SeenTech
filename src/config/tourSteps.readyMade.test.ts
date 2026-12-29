import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { tourChecklist } from './tourSteps';
import { checklistDone } from '../hooks/useSetupChecklist';

// seen-ready-made-vertical-task.md, question 5: a ready-made shop's first steps are its first product, then its
// first sale -- not the first fabric and the first order.
describe('a ready-made shop\'s «خطوات البدء السريع»', () => {
  it('the shop, its first product, its first sale, then a customer; no order', () => {
    expect(tourChecklist(true, true).map((i) => [i.id, i.route])).toEqual([
      ['shop_profile', '/settings'], ['add_product', '/inventory?do=add'], ['first_sale', '/sales'], ['add_customer', '/customers'],
    ]);
  });

  it('the first product is done once the shop has a product', () => {
    expect(checklistDone(tourChecklist(true, true), { shop_profile: true, add_product: true, first_sale: true, add_customer: true }).isComplete).toBe(true);
    expect(readFileSync('src/hooks/useSetupChecklist.ts', 'utf8')).toMatch(/add_product: progress\.has_stock/);
  });

  it('every other shop as before', () => {
    expect(tourChecklist(true).map((i) => i.id)).toEqual(['shop_profile', 'add_stock', 'add_customer', 'first_order', 'first_sale']);
    expect(tourChecklist(true, false).map((i) => i.id)).toEqual(['shop_profile', 'add_stock', 'add_customer', 'first_order', 'first_sale']);
  });

  it('the bar and the tour ask for the shop\'s own list', () => {
    for (const f of ['src/components/SetupChecklistBar.tsx', 'src/components/OnboardingTour.tsx']) {
      expect(readFileSync(f, 'utf8')).toContain('useTourChecklist(');
    }
    expect(readFileSync('src/hooks/useTourChecklist.ts', 'utf8')).toMatch(/tourChecklist\(posOn, readyMade\)/);
  });
});
