import { useSyncExternalStore } from 'react';
import type { GuideForm, GuideTab } from './firstOrderSteps';

/**
 * The first order guide's memory (seen-first-order-guide-task.md, plan 1): per shop and staff member in
 * localStorage, `{ step, status }` -- the furthest step shown, and running / skipped / done. `forced`: started
 * again from the help menu, so it runs even in a shop that has orders.
 */
export interface GuideState {
  step: number;
  status: 'running' | 'skipped' | 'done';
  forced?: boolean;
}

/** Told when the state changes from outside the guide (the help menu). */
export const GUIDE_EVENT = 'seen:first-order-guide';

const keyOf = (tenantId: string, staffId: string) => `seen.firstOrderGuide.${tenantId}.${staffId}`;

export function readGuideState(tenantId: string, staffId: string): GuideState | null {
  try {
    const raw = localStorage.getItem(keyOf(tenantId, staffId));
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed.step === 'number' && typeof parsed.status === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export function writeGuideState(tenantId: string, staffId: string, state: GuideState): void {
  try { localStorage.setItem(keyOf(tenantId, staffId), JSON.stringify(state)); } catch { /* private mode: this visit only */ }
}

/** «دليل أول طلب» in the help menu: from the first step, even with orders (question 9). */
export function restartFirstOrderGuide(tenantId: string, staffId: string): void {
  writeGuideState(tenantId, staffId, { step: 0, status: 'running', forced: true });
  window.dispatchEvent(new CustomEvent(GUIDE_EVENT));
}

// ---- The order's form, as the guide needs it (the form is in the page, the guide over the pages). ----

interface Snapshot {
  form: GuideForm | null;
  /** Kept after the form goes: the order was saved (the page may close right after). */
  saved: boolean;
}

let snapshot: Snapshot = { form: null, saved: false };
let openTab: ((tab: GuideTab) => void) | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** The order's form says where it is (null when it closes); `setTab` opens a phone's tab. */
export function reportGuideForm(form: GuideForm | null, setTab: ((tab: GuideTab) => void) | null): void {
  openTab = setTab;
  snapshot = { form, saved: snapshot.saved || !!form?.saved };
  emit();
}

/** The guide took the save in. */
export function clearGuideSaved(): void {
  if (!snapshot.saved) return;
  snapshot = { ...snapshot, saved: false };
  emit();
}

/** Opens the order's tab holding a step (under 900px); nothing without an order on screen. */
export function openGuideTab(tab: GuideTab): void {
  openTab?.(tab);
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useGuideSnapshot(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

/** For tests. */
export function resetGuideForm(): void {
  snapshot = { form: null, saved: false };
  openTab = null;
  emit();
}
