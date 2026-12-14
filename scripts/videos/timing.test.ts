import { describe, expect, it } from 'vitest';
import {
  AFTER_ACTION_S, DIGIT_MS, END_HOLD_S, STEP_MIN_S, TYPE_MS, cursorExpr, durationLimits, easeInOut, holdFor,
  middleOf, shown, spotInFrame, spotRect, stepProblems, typeDelay, type Move,
} from './timing';

// seen-customer-videos-fix-task.md: the rules the recorder keeps, so a step can no longer run ahead of its
// caption (ف4), and a step that does not show what it says fails the build (ف5).

const VIEW = { width: 1280, height: 640, dsf: 1.5 };

describe('the pace', () => {
  it('types words at 90 ms a letter and numbers at 140 ms a digit', () => {
    expect(TYPE_MS).toBe(90);
    expect(DIGIT_MS).toBe(140);
    for (const n of ['0550000104', '58', '18.5', '150', '4826']) expect(typeDelay(n), n).toBe(140);
    for (const w of ['عبدالرحمن الحربي', 'abdullah@example.com', 'Seen-Video-2026', 'حي المروج']) expect(typeDelay(w), w).toBe(90);
  });

  it('eases the pointer: still at both ends, half way at the middle', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
    expect(easeInOut(-1)).toBe(0);
    expect(easeInOut(2)).toBe(1);
  });
});

describe('a step\'s time', () => {
  it('lasts 3 s at least, even with nothing done in it', () => {
    expect(STEP_MIN_S).toBe(3);
    expect(holdFor({ now: 10.5, stepStart: 10, lastAction: null, last: false })).toBeCloseTo(2.5);
    expect(holdFor({ now: 14, stepStart: 10, lastAction: null, last: false })).toBe(0);
  });

  it('holds 1.2 s after its last action before the next step, whatever came before', () => {
    expect(AFTER_ACTION_S).toBe(1.2);
    expect(holdFor({ now: 20, stepStart: 10, lastAction: 19.9, last: false })).toBeCloseTo(1.1);
    expect(holdFor({ now: 22, stepStart: 10, lastAction: 19.9, last: false })).toBe(0);
  });

  it('holds 2.5 s after the video\'s last action', () => {
    expect(END_HOLD_S).toBe(2.5);
    expect(holdFor({ now: 30, stepStart: 20, lastAction: 30, last: true })).toBeCloseTo(2.5);
  });

  it('is checked and shown at its middle', () => {
    expect(middleOf({ start: 4, end: 10 })).toBe(7);
  });
});

describe('the spotlight', () => {
  it('is the element and 8 px around it', () => {
    expect(spotRect({ x: 100, y: 200, w: 300, h: 48 }, VIEW)).toEqual({ x: 92, y: 192, w: 316, h: 64 });
  });

  it('stays inside the frame with its ring, at an edge and for a part bigger than the screen', () => {
    const top = spotRect({ x: 1200, y: 2, w: 78, h: 40 }, VIEW);
    expect(spotInFrame(top, VIEW)).toBe(true);
    const menu = spotRect({ x: 1000, y: -100, w: 280, h: 1400 }, VIEW);
    expect(spotInFrame(menu, VIEW)).toBe(true);
    expect(menu.h).toBeLessThanOrEqual(VIEW.height);
    expect(spotInFrame({ x: -20, y: 10, w: 100, h: 40 }, VIEW)).toBe(false);
  });

  it('counts an element as shown when nine tenths of it are on the screen, or it fills half the screen', () => {
    expect(shown({ x: 10, y: 10, w: 100, h: 40 }, VIEW)).toBe(true);
    expect(shown({ x: 10, y: 620, w: 100, h: 40 }, VIEW)).toBe(false); // half of it below the frame
    expect(shown({ x: 1000, y: 0, w: 280, h: 2000 }, VIEW)).toBe(false); // a third of the screen
    expect(shown({ x: 0, y: -50, w: 1280, h: 900 }, VIEW)).toBe(true);
    expect(shown(null, VIEW)).toBe(false);
    expect(shown({ x: 10, y: 10, w: 0, h: 0 }, VIEW)).toBe(false);
  });
});

describe('the check of each step', () => {
  const field = { x: 600, y: 300, w: 300, h: 48 };
  const ok = {
    view: VIEW,
    frames: [{ t: 1, target: field }, { t: 3, target: field }, { t: 5, target: field }],
    spots: [{ box: field, rect: spotRect(field, VIEW), start: 1.2, end: 5 }],
    caps: [{ i: 0, text: 'اكتب اسم العميل ورقم جواله', start: 0.5, end: 5.5 }],
  };

  it('passes a step whose element and spotlight are on the screen', () => {
    expect(stepProblems(ok)).toEqual([]);
  });

  it('fails a step whose element is not on the screen at its middle (the caption ahead of the screen)', () => {
    const p = stepProblems({ ...ok, frames: [{ t: 1, target: field }, { t: 3, target: null }, { t: 5, target: field }] });
    expect(p).toEqual([expect.stringMatching(/^step 1 «اكتب اسم العميل ورقم جواله»: its element is not on the screen at 3\.0 s$/)]);
  });

  it('fails a step with no spotlight, and a spotlight on something scrolled away', () => {
    expect(stepProblems({ ...ok, spots: [] })).toEqual(['step 1 «اكتب اسم العميل ورقم جواله»: no spotlight']);
    const away = { x: 600, y: 900, w: 300, h: 48 };
    expect(stepProblems({ ...ok, spots: [{ box: away, rect: spotRect(away, VIEW), start: 2, end: 4 }] })).toEqual([
      expect.stringMatching(/the spotlight at 2\.0 s is (not inside the frame|on something off the screen)/),
    ]);
  });
});

describe('the pointer drawn by the composer', () => {
  // The expression ffmpeg evaluates, evaluated here the same way.
  const at = (expr: string, t: number): number => {
    const fns = { clip: (v: number, a: number, b: number) => Math.min(Math.max(v, a), b), lt: (a: number, b: number) => (a < b ? 1 : 0), pow: Math.pow, iff: (c: number, a: number, b: number) => (c ? a : b) };
    return new Function('t', 'clip', 'lt', 'pow', 'iff', `return ${expr.replace(/\bif\(/g, 'iff(')};`)(t, fns.clip, fns.lt, fns.pow, fns.iff) as number;
  };
  const moves: Move[] = [
    { t0: 1, t1: 1.6, x0: 640, y0: 500, x1: 900, y1: 300 },
    { t0: 4, t1: 4.6, x0: 900, y0: 300, x1: 200, y1: 300 },
  ];

  it('starts where the pointer starts, at the device scale, less the sprite\'s offset', () => {
    expect(at(cursorExpr(moves, 'x', 640, 1.5, 3), 0)).toBeCloseTo(957);
  });

  it('follows each move, ends where it ends, and holds between moves', () => {
    const x = cursorExpr(moves, 'x', 640, 1.5); const y = cursorExpr(moves, 'y', 500, 1.5);
    expect(at(x, 1.3)).toBeCloseTo((640 + 260 * 0.5) * 1.5);
    expect(at(x, 2)).toBeCloseTo(1350);
    expect(at(y, 3)).toBeCloseTo(450);
    expect(at(x, 9)).toBeCloseTo(300);
    expect(at(y, 9)).toBeCloseTo(450);
  });

  it('leaves out the moves along the other axis', () => {
    expect(cursorExpr(moves, 'y', 500, 1.5).match(/clip\(/g)).toHaveLength(3); // one move in y, its u three times
  });
});

describe('the length of a video', () => {
  it('is 36 to 51 s, and to 60 s for video 5 with its three layouts', () => {
    expect(durationLimits(4)).toEqual([36, 54]);
    expect(durationLimits(3)).toEqual([36, 51]);
    expect(durationLimits(5)).toEqual([36, 60]);
  });
});
