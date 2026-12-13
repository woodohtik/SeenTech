import { describe, it, expect, beforeEach } from 'vitest';
import { startTurnMarks, TURN_MARK_PREFIX } from './turnMarks';

// seen-assistant-speed-task.md, phase 0: in the browser, from pressing send
// to the first words, to the first data card, and to the end of the reply.
// Browser performance entries only; nothing is sent anywhere.

const measures = () => performance.getEntriesByType('measure').filter((e) => e.name.startsWith(TURN_MARK_PREFIX));

describe('startTurnMarks', () => {
  beforeEach(() => {
    performance.clearMarks();
    performance.clearMeasures();
  });

  it('measures the first words, the first card and the end, once each', () => {
    const marks = startTurnMarks();
    marks.firstText();
    marks.firstText();
    marks.firstCard();
    marks.firstCard();
    marks.done({ phases: { auth: 12 }, total: 900 });
    expect(measures().map((m) => m.name)).toEqual([
      `${TURN_MARK_PREFIX}first_text`,
      `${TURN_MARK_PREFIX}first_card`,
      `${TURN_MARK_PREFIX}done`,
    ]);
  });

  it('keeps the server timings with the end measure', () => {
    const marks = startTurnMarks();
    marks.done({ phases: { auth: 12 }, total: 900 });
    const done = measures().find((m) => m.name.endsWith('done')) as PerformanceMeasure;
    expect(done.detail).toEqual({ server: { phases: { auth: 12 }, total: 900 } });
  });

  it('two turns do not mix: each has its own start mark', () => {
    const a = startTurnMarks();
    const b = startTurnMarks();
    a.done();
    b.done();
    expect(measures().filter((m) => m.name.endsWith('done'))).toHaveLength(2);
    expect(performance.getEntriesByType('mark').filter((m) => m.name.startsWith(TURN_MARK_PREFIX))).toHaveLength(0);
  });

  it('never throws when the browser has no performance marks', () => {
    const saved = performance.mark;
    // @ts-expect-error simulating an old browser
    performance.mark = undefined;
    try {
      const marks = startTurnMarks();
      expect(() => { marks.firstText(); marks.done(); }).not.toThrow();
    } finally {
      performance.mark = saved;
    }
  });
});
