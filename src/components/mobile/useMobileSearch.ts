import { useEffect, useRef, useSyncExternalStore } from 'react';

/** What a page offers the top bar's search: its own box's value, and how to change it. */
export interface MobileSearch {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

type Slot = { get: () => MobileSearch };
let slot: Slot | null = null;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => { version++; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/**
 * seen-mobile-first-task.md, phase 1: a page with a search hands it to the phone's top bar, which then
 * shows a search button, and its box in the title's place. The page keeps its value: the same filter
 * on the computer, where the page's own box stays. Pass null for no search.
 */
export function useMobileSearch(search: MobileSearch | null): void {
  const ref = useRef(search);
  ref.current = search;
  const on = search !== null;
  useEffect(() => {
    if (!on) return;
    const mine: Slot = { get: () => ref.current as MobileSearch };
    slot = mine;
    emit();
    return () => { if (slot === mine) { slot = null; emit(); } };
  }, [on]);
  const value = search?.value;
  useEffect(() => { if (on) emit(); }, [on, value]);
}

/** The top bar's side: the page's search now, or null. */
export function useMobileSearchSlot(): MobileSearch | null {
  useSyncExternalStore(subscribe, () => version, () => version);
  return slot ? slot.get() : null;
}
