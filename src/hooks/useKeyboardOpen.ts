import { useEffect, useState } from 'react';

/** What the keyboard takes, at least: less is the browser's own bars moving (seen-mobile-first-task.md, phase 1). */
export const KEYBOARD_MIN_PX = 150;

/** The screen's keyboard is up: the visible area is that much shorter than the window. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const read = () => setOpen(window.innerHeight - vv.height > KEYBOARD_MIN_PX);
    read();
    vv.addEventListener('resize', read);
    return () => vv.removeEventListener('resize', read);
  }, []);
  return open;
}
