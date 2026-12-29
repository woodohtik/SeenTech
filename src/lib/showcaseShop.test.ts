// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { isShowcaseShop, setShowcaseShop, useShowcaseShop } from './showcaseShop';

describe('«محل عرض» (seen-showcase-shop-task.md)', () => {
  afterEach(() => setShowcaseShop(false));

  it('off until the shop\'s row says so', () => {
    expect(isShowcaseShop()).toBe(false);
    expect(document.documentElement.classList.contains('seen-showcase')).toBe(false);
  });

  it('on: the page is flagged, and every reader hears it', () => {
    const { result } = renderHook(() => useShowcaseShop());
    expect(result.current).toBe(false);
    act(() => setShowcaseShop(true));
    expect(result.current).toBe(true);
    expect(isShowcaseShop()).toBe(true);
    expect(document.documentElement.classList.contains('seen-showcase')).toBe(true);
    act(() => setShowcaseShop(false));
    expect(result.current).toBe(false);
    expect(document.documentElement.classList.contains('seen-showcase')).toBe(false);
  });
});
