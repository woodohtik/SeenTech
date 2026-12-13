import { useEffect, useSyncExternalStore } from 'react';

/**
 * Whether the cashier's side cart is on screen (seen-assistant-button-sales-side-task.md,
 * phase 1). From 1024px the cart fills the bottom left, where the assistant's
 * floating button sits on every page; while it is there the button gives way to
 * «المساعد» at the end of «المبيعات»' tab bar. Below 1024px the cart is a drawer
 * and nothing changes (Q2).
 */
let onScreen = false;
const listeners = new Set<() => void>();

export function setPosCartOnScreen(on: boolean): void {
  if (on === onScreen) return;
  onScreen = on;
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function usePosCartOnScreen(): boolean {
  return useSyncExternalStore(subscribe, () => onScreen, () => false);
}

const WIDE = '(min-width: 1024px)';

/** Called by the side cart (not the phone's drawer): on screen while mounted, from 1024px. */
export function useReportPosCartOnScreen(report: boolean): void {
  useEffect(() => {
    if (!report || typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia(WIDE);
    const update = () => setPosCartOnScreen(query.matches);
    update();
    query.addEventListener('change', update);
    return () => {
      query.removeEventListener('change', update);
      setPosCartOnScreen(false);
    };
  }, [report]);
}
