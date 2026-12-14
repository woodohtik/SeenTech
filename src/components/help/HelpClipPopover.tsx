/**
 * A help clip on hover (seen-help-clips-task.md, phase 1): beside a section of the sidebar (on the
 * content's side), under a button, always inside the screen. A panel, not a window: the page stays
 * as it is, nothing takes the focus, and the mouse can go onto it without it closing.
 */
import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Maximize2, RotateCcw } from 'lucide-react';
import { ClipPlayer } from './clips/ClipPlayer';
import { ClipHead, useClipScene } from './clips/ClipHead';
import { helpClip, type ClipId } from './helpClips';

const GAP = 12;
const EDGE = 12;
export const POPOVER_W = 380;

type Rect = { left: number; right: number; top: number; bottom: number };
type Size = { w: number; h: number };

/** Where the clip goes: beside the section (to its left in Arabic), or under the button (its end edge on the button's). */
export function placePopover(r: Rect, size: Size, vp: Size, where: 'side' | 'below', dir: 'rtl' | 'ltr'): { left: number; top: number } {
  let left: number;
  let top: number;
  if (where === 'side') {
    left = dir === 'rtl' ? r.left - size.w - GAP : r.right + GAP;
    top = r.top - 10;
  } else {
    left = dir === 'rtl' ? r.right - size.w : r.left;
    top = r.bottom + 10;
  }
  return {
    left: Math.max(EDGE, Math.min(left, vp.w - size.w - EDGE)),
    top: Math.max(EDGE, Math.min(top, vp.h - size.h - EDGE)),
  };
}

interface Props {
  id: ClipId;
  title: string;
  el: HTMLElement | null;
  off: boolean;
  onOff: (on: boolean) => void;
  onEnter: () => void;
  onLeave: () => void;
  onLoop: (n: number) => void;
  onExpand: () => void;
  onClose: () => void;
}

export default function HelpClipPopover({ id, title, el, off, onOff, onEnter, onLeave, onLoop, onExpand, onClose }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const scene = useClipScene(id);
  const panel = useRef<HTMLDivElement>(null);
  const [restart, setRestart] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const vp = { w: window.innerWidth, h: window.innerHeight };
      const w = Math.min(POPOVER_W, vp.w - 2 * EDGE);
      const h = panel.current?.offsetHeight || 330;
      if (!el) { setPos({ left: (vp.w - w) / 2, top: Math.max(EDGE, (vp.h - h) / 2) }); return; }
      const dir = document.documentElement.dir === 'ltr' ? 'ltr' : 'rtl';
      setPos(placePopover(el.getBoundingClientRect(), { w, h }, vp, helpClip(id).nav ? 'side' : 'below', dir));
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [el, id, scene]);

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-labelledby={titleId}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="seen-enter-zoom fixed z-[160] rounded-2xl border border-border bg-surface p-3 text-content shadow-2xl"
      style={{ width: `min(${POPOVER_W}px, calc(100vw - ${2 * EDGE}px))`, left: pos?.left ?? -9999, top: pos?.top ?? 0 }}
    >
      <ClipHead titleId={titleId} title={title} scene={scene} onClose={onClose} />
      {scene ? <ClipPlayer scene={scene} onLoop={onLoop} restart={restart} /> : <div className="aspect-[356/210] w-full animate-pulse rounded-xl bg-surface-muted" />}
      <div className="flex items-center gap-1.5 text-sm">
        <button type="button" onClick={onExpand} className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 font-bold hover:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          <Maximize2 size={14} aria-hidden="true" />{t('help.clips.expand')}
        </button>
        <button type="button" onClick={() => setRestart((n) => n + 1)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 font-bold hover:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          <RotateCcw size={14} aria-hidden="true" />{t('help.clips.again')}
        </button>
        <label className="ms-auto flex min-h-8 cursor-pointer items-center gap-1.5 text-content-muted">
          <input type="checkbox" checked={off} onChange={(e) => onOff(e.target.checked)} className="size-4 accent-[var(--color-brand)]" />
          {t('help.clips.dont_show')}
        </label>
      </div>
    </div>,
    document.body,
  );
}
