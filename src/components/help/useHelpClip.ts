import { useEffect, useRef } from 'react';
import type React from 'react';
import { useHelpClipHost } from './helpClipContext';
import type { ClipId } from './helpClips';

/** A press held this long on a phone or a tablet opens the button's clip; a shorter one is the button's. */
export const LONG_PRESS_MS = 500;

const wide = () => { try { return window.matchMedia('(min-width: 1024px)').matches; } catch { return true; } };

export interface HelpTargetProps {
  'data-help'?: ClipId;
  onMouseEnter?: React.MouseEventHandler<HTMLElement>;
  onMouseLeave?: React.MouseEventHandler<HTMLElement>;
  onPointerDown?: React.PointerEventHandler<HTMLElement>;
  onPointerUp?: React.PointerEventHandler<HTMLElement>;
  onPointerCancel?: React.PointerEventHandler<HTMLElement>;
  onClickCapture?: React.MouseEventHandler<HTMLElement>;
  onContextMenu?: React.MouseEventHandler<HTMLElement>;
}

/**
 * The props that give an element its help clip (seen-help-clips-task.md, phase 1): hover on a
 * computer, a long press on a phone. `badge`: the clip no longer opens on hover (watched twice,
 * or turned off), so the element shows a small ▶ that opens it. Nothing at all for someone who
 * cannot see the clip, or outside the app's frame.
 */
export function useHelpClip(id: ClipId | null): { props: HelpTargetProps; badge: boolean; open: (el: HTMLElement | null) => void } {
  const host = useHelpClipHost();
  const timer = useRef<number | undefined>(undefined);
  const swallow = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!host || !id || !host.allowed(id)) return { props: {}, badge: false, open: () => undefined };
  const stop = () => window.clearTimeout(timer.current);
  return {
    props: {
      'data-help': id,
      onMouseEnter: (e) => host.hoverStart(id, e.currentTarget, e.buttons !== 0),
      onMouseLeave: () => host.hoverEnd(id),
      onPointerDown: (e) => {
        if (e.pointerType === 'mouse') { host.press(id); return; }
        stop();
        swallow.current = false;
        const el = e.currentTarget;
        timer.current = window.setTimeout(() => { swallow.current = true; host.openNow(id, el, 'sheet'); }, LONG_PRESS_MS);
      },
      onPointerUp: stop,
      onPointerCancel: stop,
      // The long press opened the clip: the click that ends it is not the button's.
      onClickCapture: (e) => { if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); } },
      onContextMenu: (e) => { if (swallow.current) e.preventDefault(); },
    },
    badge: host.badge(id),
    // The ▶: beside the element on a computer, from below on a phone or a tablet.
    open: (el) => host.openNow(id, el, wide() ? 'pop' : 'sheet'),
  };
}
