import { useLayoutEffect, useState, type RefObject } from 'react';

export interface ElementSize { w: number; h: number }

/**
 * An element's own width and height in px, kept as they change (0 x 0 while it
 * is hidden or not yet laid out). For a part of a page that must fit a box it
 * does not size itself -- the new order's piece page draws the thobe as tall
 * as the room left for it. The element must be in the page when this mounts.
 * `fixed`: a given size instead (tests). `keepWhenHidden`: hidden (its tab is
 * closed) it keeps the size it last had, so it comes back as it was.
 */
export function useElementSize(ref: RefObject<HTMLElement | null>, fixed?: ElementSize, keepWhenHidden = false): ElementSize {
  const [size, setSize] = useState<ElementSize>(fixed ?? { w: 0, h: 0 });
  const fw = fixed?.w;
  const fh = fixed?.h;
  useLayoutEffect(() => {
    if (fw !== undefined && fh !== undefined) { setSize({ w: fw, h: fh }); return; }
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      if (keepWhenHidden && r.width === 0 && r.height === 0) return;
      setSize((s) => (Math.abs(s.w - r.width) < 0.5 && Math.abs(s.h - r.height) < 0.5 ? s : { w: r.width, h: r.height }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fw, fh, keepWhenHidden]);
  return size;
}
