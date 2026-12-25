// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MS, REPLY_DISTANCE, swipeOutcome, useBubbleGestures } from './useBubbleGestures';

// seen-salem-chat-round2-task.md, items 3 and 4: on a phone, a bubble swiped toward the reading start
// (left in Arabic and Urdu, right in English) by 48px or more is replied to; less springs back. A swipe
// starting in the first 24px from a screen edge is the phone's own back. Half a second's press opens the
// menu; moving over 6px cancels it; going up or down is the scroll's.
describe('swipeOutcome', () => {
  const at = { width: 390 };
  it('47px springs back, 48px replies (Arabic: to the left)', () => {
    expect(swipeOutcome({ startX: 200, dx: -47, dy: 0, rtl: true, ...at })).toBe('none');
    expect(swipeOutcome({ startX: 200, dx: -REPLY_DISTANCE, dy: 0, rtl: true, ...at })).toBe('reply');
    expect(swipeOutcome({ startX: 200, dx: 60, dy: 0, rtl: true, ...at })).toBe('none');
  });
  it('English: to the right', () => {
    expect(swipeOutcome({ startX: 200, dx: 48, dy: 0, rtl: false, ...at })).toBe('reply');
    expect(swipeOutcome({ startX: 200, dx: -60, dy: 0, rtl: false, ...at })).toBe('none');
  });
  it('from either edge (24px): ignored', () => {
    expect(swipeOutcome({ startX: 20, dx: 80, dy: 0, rtl: false, ...at })).toBe('none');
    expect(swipeOutcome({ startX: 375, dx: -80, dy: 0, rtl: true, ...at })).toBe('none');
  });
  it('more up or down than sideways: the scroll\'s', () => {
    expect(swipeOutcome({ startX: 200, dx: -60, dy: 70, rtl: true, ...at })).toBe('none');
  });
});

// jsdom has no PointerEvent: a MouseEvent with the pointer's type and id stands in for it.
class TestPointerEvent extends MouseEvent {
  pointerType: string;
  pointerId: number;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? '';
    this.pointerId = init.pointerId ?? 0;
  }
}
(window as any).PointerEvent ??= TestPointerEvent;

function Probe({ rtl = true, onReply = vi.fn(), onMenu = vi.fn() }: { rtl?: boolean; onReply?: () => void; onMenu?: () => void }) {
  const g = useBubbleGestures({ rtl, onReply, onMenu });
  return <div data-testid="b" {...g.handlers} style={{ transform: `translateX(${g.offset}px)` }} />;
}

describe('useBubbleGestures', () => {
  beforeEach(() => { vi.useFakeTimers(); Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true }); });
  afterEach(() => { vi.useRealTimers(); cleanup(); });
  const b = () => screen.getByTestId('b');
  const touch = { pointerType: 'touch', pointerId: 1 };

  it('a 60px swipe replies; the bubble follows the finger, then goes back', () => {
    const onReply = vi.fn();
    render(<Probe onReply={onReply} />);
    fireEvent.pointerDown(b(), { ...touch, clientX: 200, clientY: 300 });
    fireEvent.pointerMove(b(), { ...touch, clientX: 140, clientY: 302 });
    expect(b().style.transform).not.toBe('translateX(0px)');
    fireEvent.pointerUp(b(), { ...touch, clientX: 140, clientY: 302 });
    expect(onReply).toHaveBeenCalledTimes(1);
    expect(b().style.transform).toBe('translateX(0px)');
  });

  it('half a second\'s press opens the menu; moving 7px first does not', () => {
    const onMenu = vi.fn();
    render(<Probe onMenu={onMenu} />);
    fireEvent.pointerDown(b(), { ...touch, clientX: 200, clientY: 300 });
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS); });
    expect(onMenu).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(b(), touch);
    fireEvent.pointerDown(b(), { ...touch, clientX: 200, clientY: 300 });
    fireEvent.pointerMove(b(), { ...touch, clientX: 200, clientY: 307 });
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS); });
    expect(onMenu).toHaveBeenCalledTimes(1);
  });

  it('a mouse does neither (a computer uses the right click and the menu button)', () => {
    const onReply = vi.fn();
    const onMenu = vi.fn();
    render(<Probe onReply={onReply} onMenu={onMenu} />);
    fireEvent.pointerDown(b(), { pointerType: 'mouse', pointerId: 1, clientX: 200, clientY: 300 });
    fireEvent.pointerMove(b(), { pointerType: 'mouse', pointerId: 1, clientX: 120, clientY: 300 });
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS); });
    fireEvent.pointerUp(b(), { pointerType: 'mouse', pointerId: 1, clientX: 120, clientY: 300 });
    expect(onReply).not.toHaveBeenCalled();
    expect(onMenu).not.toHaveBeenCalled();
  });
});
