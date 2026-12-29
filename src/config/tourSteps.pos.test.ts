import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOUR_CHECKLIST, buildTourSteps, tourChecklist } from './tourSteps';

// seen-remove-pos-mens-tailoring-task.md, phase 5 item 6: a shop without the selling screen is
// not walked through it; after «الرئيسية» the tour goes to the first order.
const all = { hasPermission: () => true, role: 'owner', isMobile: false };
const ids = (posOn?: boolean) => buildTourSteps({ ...all, posOn }).map((s) => s.id);
const SELLING = ['pos_intro', 'pos_shift', 'pos_subtabs'];

describe('the tour, with and without the selling screen', () => {
  it('with it (or before the shop is known): the steps of today', () => {
    expect(ids(true)).toEqual(ids());
    for (const id of SELLING) expect(ids(true)).toContain(id);
    expect(ids(true)[ids(true).indexOf('dashboard') + 1]).toBe('pos_intro');
  });

  it('without it: no step of the selling screen, and the first order comes in its place', () => {
    for (const id of SELLING) expect(ids(false)).not.toContain(id);
    expect(ids(false)[ids(false).indexOf('dashboard') + 1]).toBe('orders_new');
    expect(ids(false)).toEqual(ids(true).filter((id) => !SELLING.includes(id)));
  });
});

describe('the setup list', () => {
  it('with the selling screen: the five of today', () => {
    expect(tourChecklist(true)).toEqual(TOUR_CHECKLIST);
    expect(tourChecklist(true).map((i) => i.id)).toContain('first_sale');
  });

  it('without it: «أول عملية بيع» is not asked for, «أول طلب» stays', () => {
    expect(tourChecklist(false).map((i) => i.id)).toEqual(['shop_profile', 'add_stock', 'add_customer', 'first_order']);
  });

  it('the tour and the bar both read the list by the shop', () => {
    for (const file of ['src/components/OnboardingTour.tsx', 'src/components/SetupChecklistBar.tsx']) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).toContain('useTourChecklist('); // one list for both (hooks/useTourChecklist.ts)
      expect(source, file).not.toContain('TOUR_CHECKLIST.filter');
    }
    expect(readFileSync('src/hooks/useTourChecklist.ts', 'utf8')).toContain('tourChecklist(posOn');
    expect(readFileSync('src/components/OnboardingTour.tsx', 'utf8')).toMatch(/buildTourSteps\(\{[^}]*posOn[^}]*\}\)/);
  });
});
