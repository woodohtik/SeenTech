// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { splitReplyParts, revealDelay, useRevealParts, MAX_TYPING_MS } from './replyParts';

afterEach(() => { cleanup(); vi.useRealTimers(); });

// seen-salem-employee-task.md, phase 1 item 1: Salem separates his messages
// with an empty line; the page shows each one as its own bubble, with
// «يكتب…» between them for up to 1.7 seconds.
describe('splitReplyParts', () => {
  it('one bubble per paragraph, 4 at the most', () => {
    expect(splitReplyParts('أول\n\nثاني')).toEqual(['أول', 'ثاني']);
    expect(splitReplyParts('1\n\n2\n\n3\n\n4\n\n5')).toEqual(['1', '2', '3', '4\n5']);
    expect(splitReplyParts('')).toEqual([]);
    expect(splitReplyParts('سطر\nوسطر')).toEqual(['سطر\nوسطر']);
  });
});

describe('revealDelay', () => {
  it('a short message comes sooner; none waits more than 1.7 seconds', () => {
    expect(MAX_TYPING_MS).toBe(1700);
    expect(revealDelay('تمام')).toBeLessThan(revealDelay('طلب 1045 لعبدالله القحطاني موعده اليوم وباقي عند المعلم'));
    expect(revealDelay('ط'.repeat(500))).toBe(1700);
  });
});

describe('useRevealParts', () => {
  const parts = ['عندنا 3 طلبات شغالة', 'طلب 1045 موعده اليوم', 'وطلب 1044 جاهز'];

  it('a reply arriving now: the first bubble at once, the next ones one after the other', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useRevealParts(parts, true));
    expect(result.current).toBe(1);
    act(() => { vi.advanceTimersByTime(MAX_TYPING_MS); });
    expect(result.current).toBe(2);
    act(() => { vi.advanceTimersByTime(MAX_TYPING_MS); });
    expect(result.current).toBe(3);
  });

  it('a reply opened again from before: every bubble at once', () => {
    const { result } = renderHook(() => useRevealParts(parts, false));
    expect(result.current).toBe(3);
  });

  it('a reply with no words shows nothing to wait for', () => {
    const { result } = renderHook(() => useRevealParts([], true));
    expect(result.current).toBe(0);
  });
});
