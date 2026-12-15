import { useLayoutEffect, useState, type RefObject } from 'react';

export interface ElementSize { width: number; height: number }

/**
 * An element's own width and height in px, kept as they change (or fixed ones: tests). No element: null.
 * seen-order-measure-inline-task.md, phase 1: the measurements' boxes decide by their own room.
 */
export function useElementSize(ref: RefObject<HTMLElement | null> | undefined, fixed?: ElementSize): ElementSize | null {
  const [size, setSize] = useState<ElementSize | null>(fixed ?? null);
  const fw = fixed?.width;
  const fh = fixed?.height;
  useLayoutEffect(() => {
    if (fw !== undefined && fh !== undefined) { setSize({ width: fw, height: fh }); return; }
    const el = ref?.current;
    if (!el) { setSize(null); return; }
    const read = (width: number, height: number) =>
      setSize((s) => (s && s.width === width && s.height === height ? s : { width, height }));
    const r = el.getBoundingClientRect();
    read(r.width, r.height);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => read(entry.contentRect.width, entry.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fw, fh]);
  return size;
}
