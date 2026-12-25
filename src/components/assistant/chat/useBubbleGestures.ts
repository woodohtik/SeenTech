/**
 * A bubble's touch gestures (seen-salem-chat-round2-task.md, items 3 and 4), with Pointer Events:
 *  - swipe toward the reading start (left in Arabic and Urdu, right in English) by 48px or more: reply;
 *    less springs back; a swipe starting in the first 24px from an edge is the phone's back, ignored;
 *  - press half a second: the menu; moving over 6px first cancels it;
 *  - more up or down than sideways: the scroll's (the bubble has touch-action: pan-y).
 * A mouse does neither: on a computer the menu comes from the right click and the bubble's arrow.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export const REPLY_DISTANCE = 48;
export const EDGE = 24;
export const LONG_PRESS_MS = 500;
const MOVE_CANCELS = 6;
const MAX_PULL = 72;

export function swipeOutcome({ startX, dx, dy, rtl, width }: { startX: number; dx: number; dy: number; rtl: boolean; width: number }): 'reply' | 'none' {
  if (startX < EDGE || startX > width - EDGE) return 'none';
  if (Math.abs(dy) > Math.abs(dx)) return 'none';
  const toward = rtl ? -dx : dx;
  return toward >= REPLY_DISTANCE ? 'reply' : 'none';
}

export function useBubbleGestures({ rtl, onReply, onMenu, enabled = true }: { rtl: boolean; onReply?: () => void; onMenu?: () => void; enabled?: boolean }) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const timer = useRef<number | null>(null);
  const swiping = useRef(false);
  const [offset, setOffset] = useState(0);

  const stopTimer = () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => stopTimer, []);

  const reset = useCallback(() => { stopTimer(); start.current = null; swiping.current = false; setOffset(0); }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!enabled || e.pointerType === 'mouse') return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    swiping.current = false;
    stopTimer();
    if (onMenu) timer.current = window.setTimeout(() => { timer.current = null; start.current = null; onMenu(); }, LONG_PRESS_MS);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) > MOVE_CANCELS) stopTimer();
    if (!onReply) return;
    if (!swiping.current && Math.abs(dx) > MOVE_CANCELS && Math.abs(dx) > Math.abs(dy)
      && s.x >= EDGE && s.x <= window.innerWidth - EDGE) swiping.current = true;
    if (swiping.current) {
      const toward = rtl ? Math.min(0, dx) : Math.max(0, dx);
      setOffset(Math.max(-MAX_PULL, Math.min(MAX_PULL, toward)));
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    if (s && e.pointerId === s.id && swiping.current && onReply
      && swipeOutcome({ startX: s.x, dx: e.clientX - s.x, dy: e.clientY - s.y, rtl, width: window.innerWidth }) === 'reply') onReply();
    reset();
  };

  return { offset, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: reset } };
}
