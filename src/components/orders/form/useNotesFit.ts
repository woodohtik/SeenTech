import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * seen-order-notes-photos-visible-task.md: whether the order's column (`data-order-side`) has no room for the notes
 * with their titles, so they take one line -- the whole order with nine measurements and preferences, on 1440x900 or
 * a phone's «الدفع» (golden 23). Nothing in the column scrolls; only the notes change, not the rest of the page.
 *
 *  - Titles shown and the column's parts are taller than it: one line, remembering how tall the titles were.
 *  - One line: titles again only once the room left takes what they add -- no back and forth on the edge.
 *  - A field in the notes being written in keeps its shape until it is left; a hidden column (a phone's other tab)
 *    and a page already short (`short`, one line anyway) decide nothing.
 */
export function useNotesFit(sideRef: RefObject<HTMLElement | null>, short: boolean): boolean {
  const [crowded, setCrowded] = useState(false);
  const crowdedRef = useRef(false);
  const shortRef = useRef(short);
  shortRef.current = short;
  const titledH = useRef(0);

  const measure = useCallback(() => {
    const side = sideRef.current;
    if (!side || shortRef.current) return;
    const room = side.clientHeight;
    if (!room) return;
    const parts = Array.from(side.children);
    const panel = parts.find((c) => c.hasAttribute('data-order-notes-panel'));
    if (!panel || panel.contains(document.activeElement)) return;
    const used = parts[parts.length - 1].getBoundingClientRect().bottom - parts[0].getBoundingClientRect().top;
    const panelH = panel.getBoundingClientRect().height;
    const set = (v: boolean) => { crowdedRef.current = v; setCrowded(v); };
    if (!crowdedRef.current) {
      if (used > room + 1) { titledH.current = panelH; set(true); }
    } else if (room - used >= titledH.current - panelH) {
      set(false);
    }
  }, [sideRef]);

  // After every drawing of the page (what is in the column comes from its props) ...
  useLayoutEffect(() => { measure(); });

  // ... and when the column or a part of it changes size by itself (the payment's own choices), or a field is left.
  const observer = useRef<ResizeObserver | null>(null);
  useLayoutEffect(() => {
    const side = sideRef.current;
    if (!side) return;
    const left = () => setTimeout(measure, 0);
    side.addEventListener('focusout', left);
    if (typeof ResizeObserver !== 'undefined') observer.current = new ResizeObserver(() => measure());
    return () => { side.removeEventListener('focusout', left); observer.current?.disconnect(); observer.current = null; };
  }, [sideRef, measure]);
  useLayoutEffect(() => {
    const side = sideRef.current;
    const ro = observer.current;
    if (!side || !ro) return;
    ro.observe(side);
    for (const c of Array.from(side.children)) ro.observe(c);
  });

  return crowded;
}
