import { useCallback, useRef, useState } from 'react';
import type { StylePartKey } from './figureStyleZones';

/**
 * Which part's window is open (seen-thobe-tap-style-prefs-task.md), and the
 * focus when it closes: the window gives it back to the button that opened it
 * (a mark, a card, a chip); a press on the drawing itself opened it from
 * nowhere, so the focus goes to that part's mark.
 */
export function useStylePart() {
  const [active, setActive] = useState<StylePartKey | null>(null);
  const marks = useRef(new Map<StylePartKey, HTMLButtonElement | null>());
  const close = useCallback(() => setActive((cur) => {
    if (cur) {
      requestAnimationFrame(() => {
        if (!document.activeElement || document.activeElement === document.body) marks.current.get(cur)?.focus();
      });
    }
    return null;
  }), []);
  const markRef = useCallback((part: StylePartKey, el: HTMLButtonElement | null) => { marks.current.set(part, el); }, []);
  return { active, open: setActive as (part: StylePartKey) => void, close, markRef };
}
