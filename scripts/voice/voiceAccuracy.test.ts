import { describe, expect, it } from 'vitest';
import { normalizeSpoken, parseSentences, scoreSentence, sentencesThatFailThemselves, verdict, wordAccuracy } from './voiceAccuracy';

// seen-salem-voice-messages-task.md, phase 0: 20 sentences in the dialect, 17 understood and 4 seconds at most.
describe('phase 0 scoring', () => {
  it('reads the same words the same way: hamza forms, ta marbuta, Arabic digits, marks and commas', () => {
    expect(normalizeSpoken('سجّل دفعة ٣٥٠ ريال، لطلب ١٠٧٢!')).toBe(normalizeSpoken('سجل دفعه 350 ريال لطلب 1072'));
    expect(normalizeSpoken('إبراهيم أحمد')).toBe('ابراهيم احمد');
    expect(normalizeSpoken('1,200 ريال')).toBe('1200 ريال');
  });

  it('word accuracy: one word wrong in five is 0.8', () => {
    expect(wordAccuracy('كم بعنا اليوم من الثياب', 'كم بعنا اليوم من الثوب')).toBeCloseTo(0.8);
    expect(wordAccuracy('كم بعنا اليوم', 'كم بعنا اليوم')).toBe(1);
    expect(wordAccuracy('كم بعنا اليوم', '')).toBe(0);
  });

  it('a sentence is understood when every key word is there and the words are 80% right', () => {
    const s = { n: 1, text: 'وش صار على طلب رقم 1045 حق محمد العتيبي؟', keys: ['1045', 'محمد العتيبي'] };
    expect(scoreSentence(s, 'وش صار على طلب رقم ١٠٤٥ حق محمد العتيبي').pass).toBe(true);
    const wrongNumber = scoreSentence(s, 'وش صار على طلب رقم 1054 حق محمد العتيبي');
    expect(wrongNumber.pass).toBe(false);
    expect(wrongNumber.missing).toEqual(['1045']);
    expect(scoreSentence(s, 'محمد العتيبي 1045').pass, 'keys alone are not enough').toBe(false);
  });

  it('the verdict: 17 of 20 and a median of 4 seconds pass; 16, or a slower median, stop', () => {
    const run = (passes: number, ms: number) => Array.from({ length: 20 }, (_, i) => ({ pass: i < passes, ms }));
    expect(verdict(run(17, 2500)).ok).toBe(true);
    expect(verdict(run(16, 2500)).ok).toBe(false);
    expect(verdict(run(20, 4100)).ok).toBe(false);
    expect(verdict(run(20, 4000))).toMatchObject({ ok: true, correct: 20, total: 20, medianMs: 4000, maxMs: 4000 });
  });

  it('reads the sentence list: «text | key, key», blank lines and # notes skipped, numbered in order', () => {
    const list = parseSentences('# note\nكم بعنا اليوم؟ | بعنا\n\nسجل دفعة 350 | 350, دفعة\n');
    expect(list).toEqual([
      { n: 1, text: 'كم بعنا اليوم؟', keys: ['بعنا'] },
      { n: 2, text: 'سجل دفعة 350', keys: ['350', 'دفعة'] },
    ]);
  });

  // A key word the sentence itself does not have («الخميس» in «للخميس») fails even a perfect transcript:
  // the list is checked against itself before anything is sent, and the run stops with the sentence's number.
  it('every sentence passes with its own text; one that does not is named by its number', () => {
    const good = parseSentences('غير موعد تسليم طلب 1101 للخميس الجاي | 1101, للخميس\nفيصل يبي ثياب بكبك وجبزور | بكبك, وجبزور\n');
    expect(sentencesThatFailThemselves(good)).toEqual([]);
    const bad = parseSentences('غير موعد تسليم طلب 1101 للخميس الجاي | 1101, الخميس\nكم بعنا اليوم | بعنا\nوش أكثر قماش انباع هالشهر | قماش, الشهر\n');
    expect(sentencesThatFailThemselves(bad)).toEqual([
      { n: 1, missing: ['الخميس'] },
      { n: 3, missing: ['الشهر'] },
    ]);
  });
});
