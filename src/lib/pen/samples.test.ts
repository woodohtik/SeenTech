import { describe, expect, it } from 'vitest';
import { penNumber } from './readNumber';
import { PEN_PROMPTS, parseSampleFile, promptLabel, scoreReadings, PASS } from './samples';

// seen-measure-pen-task.md, phase 0: 40 measurements written by hand, and the gate they decide.

describe('the 40 measurements to write', () => {
  it('are 40, each once, each a measurement the field takes', () => {
    expect(PEN_PROMPTS).toHaveLength(40);
    expect(new Set(PEN_PROMPTS.map((p) => p.id)).size).toBe(40);
    for (const p of PEN_PROMPTS) {
      expect(penNumber(p.text), p.id).toBe(p.value);
      expect(p.value > 0 && p.value <= 100, p.id).toBe(true);
    }
  });

  it('cover the ways a measurement is written: whole, slash, one over the other, with a point', () => {
    const count = (form: string) => PEN_PROMPTS.filter((p) => p.form === form).length;
    expect([count('whole'), count('slash'), count('stacked'), count('decimal')]).toEqual([12, 12, 8, 8]);
    // Every digit is written, more than once.
    for (const d of '0123456789') expect(PEN_PROMPTS.filter((p) => p.text.includes(d)).length, d).toBeGreaterThan(2);
  });

  it('are shown in the digits being written: 1 2 3 or ١ ٢ ٣', () => {
    const p = PEN_PROMPTS.find((x) => x.text === '58 1/2')!;
    expect(promptLabel(p, 'w')).toBe('58 1/2');
    expect(promptLabel(p, 'a')).toBe('٥٨ ١/٢');
    expect(promptLabel(PEN_PROMPTS.find((x) => x.form === 'decimal')!, 'a')).toMatch(/^[٠-٩]+٫[٠-٩]+$/);
  });
});

describe('a file of samples', () => {
  const good = { version: 1, set: 'w', writer: 'كاتب 1', at: '2026-12-27T10:00:00Z', device: { pointer: 'pen', width: 1180, height: 820 }, samples: [{ id: PEN_PROMPTS[0].id, strokes: [[[0, 0, 0], [3, 4, 16]]] }] };

  it('is read when it is one', () => {
    const f = parseSampleFile(JSON.stringify(good));
    expect(f.samples[0].strokes[0][1]).toEqual([3, 4, 16]);
    expect(f.set).toBe('w');
  });

  it.each([
    ['another version', { ...good, version: 2 }],
    ['a digit set that is not one of the two', { ...good, set: 'x' }],
    ['a measurement that is not in the list', { ...good, samples: [{ id: 'nope', strokes: [] }] }],
    ['a point that is not numbers', { ...good, samples: [{ id: PEN_PROMPTS[0].id, strokes: [[['a', 1]]] }] }],
  ])('is refused with %s', (_why, file) => expect(() => parseSampleFile(JSON.stringify(file))).toThrow());
});

describe('the score', () => {
  const r = (id: string, decision: Parameters<typeof scoreReadings>[0][number]['decision']) => ({ id, decision });
  const ids = PEN_PROMPTS.map((p) => p.id);
  const right = (i: number) => r(ids[i], { kind: 'set', value: PEN_PROMPTS[i].value });

  it('counts right the first time, asked, not read, and wrong with no question', () => {
    const s = scoreReadings([
      right(0), right(1),
      r(ids[2], { kind: 'ask', options: [PEN_PROMPTS[2].value, 3] }),
      r(ids[3], { kind: 'unread' }),
      r(ids[4], { kind: 'set', value: PEN_PROMPTS[4].value + 1 }),
    ]);
    expect(s).toMatchObject({ total: 5, right: 2, asked: 1, askedWithAnswer: 1, unread: 1, wrongSilent: 1 });
    expect(s.wrong).toEqual([{ id: ids[4], expected: PEN_PROMPTS[4].value, read: PEN_PROMPTS[4].value + 1 }]);
    expect(s.pass).toBe(false);
  });

  it('passes at 95% right and 1% or less wrong with no question (the task\'s gate)', () => {
    expect(PASS).toEqual({ right: 0.95, wrongSilent: 0.01 });
    const hundred = Array.from({ length: 100 }, (_, i) => right(i % 40));
    expect(scoreReadings(hundred).pass).toBe(true);
    const askedFive = hundred.map((x, i) => (i < 5 ? r(x.id, { kind: 'ask', options: [1, 2] }) : x));
    expect(scoreReadings(askedFive).pass).toBe(true);
    const askedSix = hundred.map((x, i) => (i < 6 ? r(x.id, { kind: 'ask', options: [1, 2] }) : x));
    expect(scoreReadings(askedSix).pass).toBe(false);
    const twoWrong = hundred.map((x, i) => (i < 2 ? r(x.id, { kind: 'set', value: 99 }) : x));
    expect(scoreReadings(twoWrong).pass).toBe(false);
  });

  it('no samples is no pass', () => expect(scoreReadings([]).pass).toBe(false));
});
