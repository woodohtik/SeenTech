import { describe, expect, it } from 'vitest';
import { aiFabClassName } from './aiFabPlacement';

// seen-assistant-button-sales-side-task.md, phase 2: the floating button is at the bottom left on
// every page, «المبيعات» included; with the cashier's cart on screen it gives way to the tab bar's.
const base = { isRtl: true, assistantOpen: false, coversPage: false, posCartOnScreen: false };

describe('aiFabClassName', () => {
  it('bottom left on a computer, in Arabic, on every page', () => {
    const c = aiFabClassName(base);
    expect(c).toContain('lg:left-6');
    expect(c).toContain('lg:right-auto');
    expect(c).not.toMatch(/17\.5rem|6\.5rem/);
    expect(c).not.toMatch(/(^| )hidden( |$)/);
  });

  it('never beside the sidebar any more', () => {
    for (const isRtl of [true, false]) {
      expect(aiFabClassName({ ...base, isRtl })).not.toMatch(/17\.5rem|6\.5rem/);
    }
  });

  it('hidden while the cashier\'s cart is on screen and the assistant is closed', () => {
    expect(aiFabClassName({ ...base, posCartOnScreen: true })).toMatch(/(^| )hidden( |$)/);
  });

  it('kept while open, so the panel stays', () => {
    expect(aiFabClassName({ ...base, posCartOnScreen: true, assistantOpen: true })).not.toMatch(/(^| )hidden( |$)/);
  });

  it('hidden over a window or a form page, as before', () => {
    expect(aiFabClassName({ ...base, coversPage: true })).toMatch(/(^| )hidden( |$)/);
  });

  it('bottom right below 1024px, as before', () => {
    expect(aiFabClassName(base)).toContain('bottom-6 right-6');
  });

  // seen-mobile-first-task.md, ق2: under 1024 the button is gone -- ✦ in the top bar opens the assistant as a sheet.
  it('not under 1024px while closed; kept open, so the sheet stays', () => {
    expect(aiFabClassName(base)).toContain('max-lg:hidden');
    expect(aiFabClassName({ ...base, assistantOpen: true })).not.toContain('max-lg:hidden');
  });
});
