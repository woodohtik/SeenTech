// seen-salem-employee-task.md, phase 1 item 1: Salem writes like a person in a
// chat -- several short messages one after the other. The server separates
// them with an empty line (salemReplyGuard.ts); here each one is its own
// bubble, and a reply that just arrived shows them one by one with «يكتب…»
// between them, up to 1.7 seconds each.
import { useEffect, useState } from 'react';

export const MAX_TYPING_MS = 1700;

/** One bubble per paragraph, 4 at the most (the same rule as the server's). */
export function splitReplyParts(text: string): string[] {
  const parts = (text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 4) return parts;
  return [...parts.slice(0, 3), parts.slice(3).join('\n')];
}

/** How long «يكتب…» shows before this message: longer for a longer one, 1.7 seconds at the most. */
export function revealDelay(part: string): number {
  return Math.min(MAX_TYPING_MS, 500 + part.length * 20);
}

/** How many of the reply's bubbles show now. `animate`: the reply arrived in this visit. */
export function useRevealParts(parts: string[], animate: boolean): number {
  const count = parts.length;
  const [shown, setShown] = useState(() => (animate ? Math.min(1, count) : count));
  // A reply's words arrive at once; when they do, the first bubble shows.
  useEffect(() => {
    if (!animate) setShown(count);
    else if (shown === 0 && count > 0) setShown(1);
    else if (shown > count) setShown(count);
  }, [animate, count, shown]);
  const next = parts[shown] || ''; // a string, so a new array with the same words does not restart the wait
  useEffect(() => {
    if (!animate || shown >= count || shown === 0) return;
    const timer = setTimeout(() => setShown((s) => Math.min(count, s + 1)), revealDelay(next));
    return () => clearTimeout(timer);
  }, [animate, shown, count, next]);
  return animate ? Math.min(shown, count) : count;
}
