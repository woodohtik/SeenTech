import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';
import { freeArea, placeCard, type Box } from './guidePlacement';

/** The first one drawn on screen (a phone's other tab is hidden; a computer may have two «حفظ الطلب»). */
function findTarget(selector: string): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.getClientRects().length > 0) ?? null;
}

const boxOf = (el: Element | null): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) };
};
const same = (a: Box | null, b: Box | null) => JSON.stringify(a) === JSON.stringify(b);
/** The shell's parts over the card (z 40): the sidebar, the phone's top bar and tab bar. */
const CHROME = '[data-tour="sidebar"], [data-mobile-topbar], [data-mobile-tabbar]';
const readChrome = (): Box[] => [...document.querySelectorAll(CHROME)].filter((el) => el.getClientRects().length > 0).map((el) => boxOf(el)!);

/**
 * The guide's frame and its card's place (seen-first-order-guide-task.md, question 3): a blue frame around the
 * place, the rest a little darker, and the page under it working as always -- the frame lets every press through
 * (no driver.js overlay: the customer's list, the date and the fabric open outside the place and must stay
 * pressable). Lists and windows the person opens (z 40 and up) show over it; the «مبروك» card (z 400) too.
 * Follows the place as the page moves; with «حركة أقل» nothing glides.
 */
export default function GuideFrame({ target, stepKey, reduced, children }: { target: string; stepKey: string; reduced: boolean; children: React.ReactNode }) {
  const [place, setPlace] = useState<Box | null>(null);
  const [cardSize, setCardSize] = useState({ width: 360, height: 150 });
  const [avoidTop, setAvoidTop] = useState(0);
  // Read before the first paint: drawn without them, the card showed over the tab bar, then glided up (golden 40).
  const [chrome, setChrome] = useState<Box[]>(readChrome);
  const [view, setView] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const cardRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    let scrolled = false;
    const look = () => {
      const el = findTarget(target);
      if (el && !scrolled) { scrolled = true; el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
      const next = boxOf(el);
      setPlace((now) => (same(now, next) ? now : next));
      const party = document.querySelector('[data-celebration]');
      const bottom = party ? Math.round(party.getBoundingClientRect().bottom) : 0;
      setAvoidTop((now) => (now === bottom ? now : bottom));
      const parts = readChrome();
      setChrome((now) => (JSON.stringify(now) === JSON.stringify(parts) ? now : parts));
      setView((now) => (now.width === window.innerWidth && now.height === window.innerHeight ? now : { width: window.innerWidth, height: window.innerHeight }));
    };
    look();
    const timer = window.setInterval(look, 250);
    window.addEventListener('resize', look);
    window.addEventListener('scroll', look, true);
    return () => { window.clearInterval(timer); window.removeEventListener('resize', look); window.removeEventListener('scroll', look, true); };
  }, [target, stepKey]);

  // The card's own size, for its place (a longer line, another language).
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const measure = () => {
      const { offsetWidth: width, offsetHeight: height } = el;
      if (height) setCardSize((now) => (now.width === width && now.height === height ? now : { width, height }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  const spot = placeCard(place, cardSize, view, avoidTop, freeArea(view, chrome));
  const glide = !reduced && 'transition-[top,left,width,height] duration-200 ease-out';
  return createPortal(
    <>
      {place && (
        <div aria-hidden="true" data-guide-frame=""
          className={cn('pointer-events-none fixed z-[35] rounded-xl border-2 border-brand', glide)}
          style={{ top: place.top - 6, left: place.left - 6, width: place.width + 12, height: place.height + 12, boxShadow: '0 0 0 4px color-mix(in srgb, var(--color-brand) 20%, transparent), 0 0 0 200vmax rgba(14, 42, 66, 0.32)' }} />
      )}
      <div ref={cardRef} className={cn('fixed z-[38]', glide)} style={{ top: spot.top, left: spot.left, width: spot.width }}>
        {children}
      </div>
    </>,
    document.body,
  );
}
