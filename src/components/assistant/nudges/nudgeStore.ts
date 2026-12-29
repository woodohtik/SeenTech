import { useSyncExternalStore } from 'react';

/**
 * What Salem's picture shows (seen-salem-employee-task.md, phase 4, founder question 1): the green count of his
 * messages not yet seen, and the first one's preview for 7 seconds. One store, because his picture is in two
 * places -- the corner launcher from 1024px, the phone's top bar under it -- and the shell between them is not
 * touched for this. useSalemNudges writes it; the two pictures read it.
 */
export interface NudgeBadge {
  count: number;
  preview: string | null;
  /** The preview was pressed: open the chat, and count it as clicked. */
  openFromPreview: (() => void) | null;
}

const EMPTY: NudgeBadge = { count: 0, preview: null, openFromPreview: null };
let state = EMPTY;
const listeners = new Set<() => void>();

export function setNudgeBadge(next: Partial<NudgeBadge>): void {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}
export function resetNudgeBadge(): void {
  state = EMPTY;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => { listeners.delete(l); });

export function useNudgeBadge(): NudgeBadge {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}
