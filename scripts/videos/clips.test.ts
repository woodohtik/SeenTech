import { describe, expect, it } from 'vitest';
import { CLIP, clipWindow, cropFor, hashedName, sizeProblems, stepsOf, textProblems } from './clips/plan';
import { CLIP_DEFINITIONS } from './clips/definitions';

// seen-help-clips-real-task.md §1 and §5 «clips.test.ts»: the fixed cut from the steps' spotlights, the limits.
const VIEW = { width: 1280, height: 640 };
const ratio = (r: { w: number; h: number }) => r.w / r.h;
const inside = (r: { x: number; y: number; w: number; h: number }) => r.x >= 0 && r.y >= 0 && r.x + r.w <= VIEW.width && r.y + r.h <= VIEW.height;
const holds = (outer: { x: number; y: number; w: number; h: number }, inner: { x: number; y: number; w: number; h: number }) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

describe('the cut: the union of the steps\' spotlights and pad, widened to 9:5, inside the page', () => {
  it('a small part in the middle: 9:5, around it with its pad', () => {
    const spots = [{ x: 600, y: 300, w: 120, h: 40 }, { x: 640, y: 360, w: 200, h: 44 }];
    const { crop, problems } = cropFor(spots, 24, VIEW);
    expect(problems).toEqual([]);
    expect(ratio(crop)).toBeCloseTo(9 / 5, 2);
    expect(inside(crop)).toBe(true);
    expect(holds(crop, { x: 600 - 24, y: 300 - 24, w: 240 + 48, h: 104 + 48 })).toBe(true);
  });

  it('a part at the page\'s edge: moved inside, not cut', () => {
    const { crop, problems } = cropFor([{ x: 1180, y: 590, w: 90, h: 40 }], 24, VIEW);
    expect(problems).toEqual([]);
    expect(inside(crop)).toBe(true);
    expect(ratio(crop)).toBeCloseTo(9 / 5, 2);
    expect(holds(crop, { x: 1180, y: 590, w: 90, h: 40 })).toBe(true);
  });

  it('a tall part: the width follows the height', () => {
    const { crop } = cropFor([{ x: 500, y: 100, w: 200, h: 400 }], 24, VIEW);
    expect(crop.h).toBeGreaterThanOrEqual(448);
    expect(ratio(crop)).toBeCloseTo(9 / 5, 2);
    expect(inside(crop)).toBe(true);
  });

  it('steps wider than 960 CSS px: a problem (split the clip or shorten it)', () => {
    const { problems } = cropFor([{ x: 40, y: 100, w: 100, h: 40 }, { x: 1100, y: 120, w: 100, h: 40 }], 24, VIEW);
    expect(problems.join(' ')).toMatch(/960/);
  });

  it('whole pixels, even, so the frames cut cleanly at 1.5x', () => {
    const { crop } = cropFor([{ x: 601.3, y: 300.7, w: 121.1, h: 40.2 }], 24, VIEW);
    for (const v of [crop.x, crop.y, crop.w, crop.h]) expect(v % 2).toBe(0);
  });
});

describe('the text in the clip: not under 11 px once made 720 wide', () => {
  const crop = { x: 0, y: 0, w: 900, h: 500 };
  it('13 px in a 900 px cut is 10.4: a problem, naming the text', () => {
    expect(textProblems([{ text: 'المتبقي', size: 13, rect: { x: 10, y: 10, w: 60, h: 18 } }], crop).join(' ')).toMatch(/المتبقي/);
  });
  it('16 px is 12.8: fine; and text outside the cut is not counted', () => {
    expect(textProblems([{ text: 'الطول', size: 16, rect: { x: 10, y: 10, w: 60, h: 20 } }], crop)).toEqual([]);
    expect(textProblems([{ text: 'بعيد', size: 9, rect: { x: 1000, y: 10, w: 60, h: 12 } }], crop)).toEqual([]);
  });
});

describe('the limits: 250 KB and 6 to 16 seconds each, 8 MB in all', () => {
  it('within them: nothing to say', () => {
    expect(sizeProblems([{ id: 'orders', bytes: 180_000, duration: 12 }])).toEqual([]);
  });
  it('a big one, a short one, a long one', () => {
    const out = sizeProblems([{ id: 'a', bytes: 260_000, duration: 10 }, { id: 'b', bytes: 100_000, duration: 5 }, { id: 'c', bytes: 100_000, duration: 17 }]).join('\n');
    expect(out).toMatch(/a: .*250/);
    expect(out).toMatch(/b: .*6/);
    expect(out).toMatch(/c: .*16/);
  });
  it('all of them over 8 MB', () => {
    const many = Array.from({ length: 37 }, (_, i) => ({ id: `c${i}`, bytes: 240_000, duration: 10 }));
    expect(sizeProblems(many).join(' ')).toMatch(/8 MB/);
  });
  it('the numbers are the task\'s: 720 x 400, 15 fps, crf 26', () => {
    expect(CLIP).toMatchObject({ width: 720, height: 400, fps: 15, crf: 26, maxBytes: 250_000, minS: 6, maxS: 16, totalBytes: 8_000_000, maxSpanPx: 960, minTextPx: 11 });
  });
});

describe('the steps and the window', () => {
  const caps = [{ i: 0, start: 2.1, end: 5.3 }, { i: 1, start: 5.3, end: 8.4 }, { i: 2, start: 8.4, end: 12.9 }];
  it('the clip starts a moment before its first step and ends with the recording (its clear last second cut to 0.4 s)', () => {
    expect(clipWindow(caps, 14.2)).toEqual({ t0: 1.7, t1: 13.6 });
  });
  it('each step\'s time from the clip\'s start, rising', () => {
    const steps = stepsOf(caps, ['help.clips.x.s1', 'help.clips.x.s2', 'help.clips.x.s3'], 1.7);
    expect(steps).toEqual([{ capKey: 'help.clips.x.s1', at: 0.4 }, { capKey: 'help.clips.x.s2', at: 3.6 }, { capKey: 'help.clips.x.s3', at: 6.7 }]);
  });
  it('a file name with the first 8 of its hash: a new video is a new name', () => {
    expect(hashedName('orders', Buffer.from('a'))).toMatch(/^orders\.[0-9a-f]{8}$/);
    expect(hashedName('orders', Buffer.from('a'))).not.toBe(hashedName('orders', Buffer.from('b')));
  });
});

describe('the four clips\' definitions', () => {
  it('orders, new_order, customers, cash: each with its steps\' lines, a pad and the files it watches', () => {
    expect(CLIP_DEFINITIONS.map((d) => d.id).sort()).toEqual(['cash', 'customers', 'new_order', 'orders']);
    for (const d of CLIP_DEFINITIONS) {
      expect(d.capKeys.length, d.id).toBeGreaterThanOrEqual(2);
      for (const k of d.capKeys) expect(k.startsWith(`help.clips.${d.id}.`), k).toBe(true);
      expect(d.pad).toBeGreaterThan(0);
      expect(d.watch.length, d.id).toBeGreaterThan(0);
    }
  });
});
