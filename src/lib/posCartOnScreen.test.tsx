// @vitest-environment jsdom
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPosCartOnScreen, usePosCartOnScreen, useReportPosCartOnScreen } from './posCartOnScreen';

// seen-assistant-button-sales-side-task.md, phase 1: whether the cashier's side cart is on screen,
// so the assistant's button can leave the corner it would cover.
let wide = true;
const listeners = new Set<() => void>();
beforeEach(() => {
  wide = true;
  listeners.clear();
  window.matchMedia = ((query: string) => ({
    get matches() { return query === '(min-width: 1024px)' && wide; },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  })) as unknown as typeof window.matchMedia;
  setPosCartOnScreen(false);
});
afterEach(cleanup);

function Cart({ report }: { report: boolean }) {
  useReportPosCartOnScreen(report);
  return null;
}

describe('posCartOnScreen', () => {
  it('is read where it is set', () => {
    const { result } = renderHook(() => usePosCartOnScreen());
    expect(result.current).toBe(false);
    act(() => setPosCartOnScreen(true));
    expect(result.current).toBe(true);
  });

  it('the side cart is on screen from 1024px while it is mounted, and not after', () => {
    const { result } = renderHook(() => usePosCartOnScreen());
    const cart = render(<Cart report />);
    expect(result.current).toBe(true);
    cart.unmount();
    expect(result.current).toBe(false);
  });

  it('below 1024px it is not, and it follows the window', () => {
    wide = false;
    const { result } = renderHook(() => usePosCartOnScreen());
    render(<Cart report />);
    expect(result.current).toBe(false);
    act(() => { wide = true; listeners.forEach((fn) => fn()); });
    expect(result.current).toBe(true);
  });

  it('the drawer cart (a phone) does not count', () => {
    const { result } = renderHook(() => usePosCartOnScreen());
    render(<Cart report={false} />);
    expect(result.current).toBe(false);
  });
});
