// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase/client', () => ({ supabase: {} }));

import { applyShopFlags } from './tenantRow';
import { isShowcaseShop } from './showcaseShop';

const cls = (name: string) => document.documentElement.classList.contains(name);

// seen-showcase-shop-task.md, question 4: what a shop's row turns on.
describe('applyShopFlags', () => {
  afterEach(() => applyShopFlags({}));

  it('a test shop: the test-data tools, as before', () => {
    applyShopFlags({ is_test: true, is_showcase: false });
    expect(cls('seen-test-tools')).toBe(true);
    expect(cls('seen-showcase')).toBe(false);
    expect(isShowcaseShop()).toBe(false);
  });

  it('«محل عرض»: no test-data tools, and the showcase flag on', () => {
    applyShopFlags({ is_test: true, is_showcase: true });
    expect(cls('seen-test-tools')).toBe(false);
    expect(cls('seen-showcase')).toBe(true);
    expect(isShowcaseShop()).toBe(true);
  });

  it('a real shop: neither', () => {
    applyShopFlags({ is_test: false, is_tax_enabled: false });
    expect(cls('seen-test-tools')).toBe(false);
    expect(isShowcaseShop()).toBe(false);
    expect(cls('seen-vat-off')).toBe(true);
  });
});
