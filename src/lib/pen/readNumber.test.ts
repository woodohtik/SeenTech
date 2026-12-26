import { describe, expect, it } from 'vitest';
import { createPenReader, penDecision, penNumber, penShow, type Guess, type Stroke } from './readNumber';

// seen-measure-pen-task.md, phase 0: the reader moved out of the mockup as it was. Here the
// digit classifier is a stub -- each test says which digit a group of strokes is -- so what
// is tested is the rest: how the strokes are split into digits, the slash, the fraction
// written one over the other, the decimal point, the Arabic zero (a dot), and when it asks.

/** A digit as a zigzag 15 wide and `h` tall at x (never straight, so never taken for a slash or a line). */
const zig = (x: number, y = 0, h = 40): Stroke => [[x, y], [x + 15, y + h / 4], [x, y + h / 2], [x + 15, y + (3 * h) / 4], [x, y + h]];
const slash = (x: number, y = 0, h = 40): Stroke => [[x + 12, y], [x + 6, y + h / 2], [x, y + h]];
const dot = (x: number, y = 38): Stroke => [[x, y], [x + 2, y + 1]];
const line = (x: number, w: number, y: number): Stroke => [[x, y], [x + w / 2, y], [x + w, y]];

/** The stub: the digit (and the other guesses) of the group whose first stroke is this one. */
function readerFor(digits: Array<[Stroke, Guess[]]>) {
  const calls: Stroke[][] = [];
  const read = createPenReader((_set, strokes) => {
    calls.push(strokes);
    const hit = digits.find(([s]) => strokes.includes(s));
    return hit ? hit[1] : [{ d: 9, p: 0.1 }];
  });
  return { read, calls };
}
const sure = (d: number): Guess[] => [{ d, p: 0.99 }, { d: (d + 1) % 10, p: 0.01 }];

describe('reading a written measurement', () => {
  it('«58»: two digits side by side', () => {
    const five = zig(0), eight = zig(25);
    const { read } = readerFor([[five, sure(5)], [eight, sure(8)]]);
    expect(read([five, eight], 'w')).toMatchObject({ text: '58', alts: [] });
  });

  it('«58 1/2»: the leaning line between two digits is the slash, with a space before the fraction', () => {
    const s = [zig(0), zig(25), zig(55), slash(78), zig(100)];
    const { read } = readerFor([[s[0], sure(5)], [s[1], sure(8)], [s[2], sure(1)], [s[4], sure(2)]]);
    expect(read(s, 'w').text).toBe('58 1/2');
  });

  it('«58» and ½ written one over the other: a flat line with a digit over it and one under it', () => {
    const five = zig(0), eight = zig(25), one = zig(68, 0, 16), two = zig(68, 24, 16);
    const { read } = readerFor([[five, sure(5)], [eight, sure(8)], [one, sure(1)], [two, sure(2)]]);
    expect(read([five, eight, one, line(60, 32, 20), two], 'w').text).toBe('58 1/2');
  });

  it('«58.5»: a small mark low between the digits is the point', () => {
    const five = zig(0), eight = zig(25), last = zig(52);
    const { read } = readerFor([[five, sure(5)], [eight, sure(8)], [last, sure(5)]]);
    expect(read([five, eight, dot(44), last], 'w').text).toBe('58.5');
  });

  it('a digit of two strokes (a 4) is read once, as one digit', () => {
    const a: Stroke = [[0, 0], [0, 25], [18, 25]];
    const b: Stroke = [[14, 5], [14, 40]];
    const { read, calls } = readerFor([[a, sure(4)]]);
    expect(read([a, b], 'w').text).toBe('4');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(2);
  });

  it('the Arabic digits: a dot is the zero («٦٠» is 60)', () => {
    const six = zig(0);
    const { read } = readerFor([[six, sure(6)]]);
    expect(read([six, dot(28, 20)], 'a').text).toBe('60');
  });

  it('it gives the least sure digit\'s probability, and the other readings of that digit to ask with', () => {
    const five = zig(0), eight = zig(25);
    const { read } = readerFor([[five, sure(5)], [eight, [{ d: 8, p: 0.55 }, { d: 3, p: 0.4 }, { d: 0, p: 0.05 }]]]);
    const r = read([five, eight], 'w');
    expect(r.text).toBe('58');
    expect(r.p).toBeCloseTo(0.55);
    expect(r.alts).toEqual(['53', '50']);
  });

  it('no ink gives an empty reading, not a guess', () => {
    const { read } = readerFor([]);
    expect(read([], 'w')).toEqual({ text: '', p: 0, alts: [] });
  });

  it('a lone mark goes to the classifier, and its low certainty is what makes the app ask', () => {
    const { read } = readerFor([]);
    expect(read([dot(0, 0)], 'w').p).toBeLessThan(0.8);
  });
});

describe('the reading as a number, as src/utils/measurementUnits.ts keeps it', () => {
  it.each([
    ['58 1/2', 58.5], ['58.5', 58.5], ['58', 58], ['24 3/4', 24.75], ['1/4', 0.25], ['61.3', 61.25], ['12 1/3', 12.25],
  ])('«%s» is %s (to the nearest quarter)', (text, value) => expect(penNumber(text)).toBe(value));

  it.each(['', '1/', '3/2', '5/0', 'abc', '58 1/2 3'])('«%s» is not a number', (text) => expect(penNumber(text)).toBeNull());

  it('shows the quarter with its glyph', () => {
    expect([58.5, 24.75, 0.25, 142].map(penShow)).toEqual(['58½', '24¾', '¼', '142']);
  });
});

describe('what the field does with a reading', () => {
  it('sure: the number is set', () => expect(penDecision({ text: '58 1/2', p: 0.95, alts: ['53 1/2'] })).toEqual({ kind: 'set', value: 58.5 }));
  it('not sure, with another reading: it asks, with both', () =>
    expect(penDecision({ text: '58', p: 0.55, alts: ['53', '50'] })).toEqual({ kind: 'ask', options: [58, 53, 50] }));
  it('not sure, but nothing else to offer: the one reading is set', () =>
    expect(penDecision({ text: '58', p: 0.55, alts: [] })).toEqual({ kind: 'set', value: 58 }));
  it('a reading that is not a measurement, with others that are: it asks with those', () =>
    expect(penDecision({ text: '5/8/', p: 0.9, alts: ['58'] })).toEqual({ kind: 'ask', options: [58] }));
  it('nothing it can offer: it says it could not read', () => {
    expect(penDecision({ text: '', p: 0, alts: [] })).toEqual({ kind: 'unread' });
    expect(penDecision({ text: '585', p: 0.99, alts: [] })).toEqual({ kind: 'unread' });
  });
});
