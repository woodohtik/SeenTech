import { useEffect, useRef, useState } from 'react';

/**
 * Headless UI (2.2.10) ends a close only when its animation does, and it can wait for one that never ends: nothing
 * is seen, and a clear layer stays over the page and takes every press (golden 11 on «جديد», golden 05 on the order's
 * status list, 1 January 2027).
 *
 * Gives a key for the <Transition>: it changes `afterMs` after a close, so whatever was left is taken off the page.
 * The new one is closed and draws nothing, and its next opening is animated like the first.
 */
export function useCloseEnds(open: boolean, afterMs: number, onGone?: () => void): number {
  const [round, setRound] = useState(0);
  const wasOpen = useRef(open);
  const gone = useRef(onGone);
  useEffect(() => { gone.current = onGone; });
  useEffect(() => {
    if (open) { wasOpen.current = true; return; }
    if (!wasOpen.current) return;
    const id = setTimeout(() => {
      wasOpen.current = false;
      setRound((n) => n + 1);
      gone.current?.();
    }, afterMs);
    return () => clearTimeout(id);
  }, [open, afterMs]);
  return round;
}
