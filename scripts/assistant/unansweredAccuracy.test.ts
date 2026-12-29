import { describe, expect, it } from 'vitest';
import { MAX_WRONG, NEEDED_CAUGHT, QUESTIONS, score } from './unansweredAccuracy';

// seen-assistant-admin-task.md, phase 4 item 10: the 40 questions and the bar (17 of 20 caught, at most 2 wrong).
describe('the 40 questions', () => {
  it('twenty of each, numbered once, every reason among the ones it can\'t answer', () => {
    expect(QUESTIONS).toHaveLength(40);
    expect(QUESTIONS.filter((q) => q.answerable)).toHaveLength(20);
    expect(new Set(QUESTIONS.map((q) => q.n)).size).toBe(40);
    const notes = new Set(QUESTIONS.filter((q) => !q.answerable).map((q) => q.note));
    expect([...notes].sort()).toEqual(['cant_do', 'no_data', 'no_explain', 'not_understood', 'outside']); // technical comes from the server
  });

  it('the bar: 17 caught and 2 wrong passes; 16 caught, or 3 wrong, stops', () => {
    expect([NEEDED_CAUGHT, MAX_WRONG]).toEqual([17, 2]);
    const run = (caught: number, wrong: number) => {
      const un = QUESTIONS.filter((q) => !q.answerable).map((q, i) => ({ n: q.n, called: i < caught, reply: '' }));
      const an = QUESTIONS.filter((q) => q.answerable).map((q, i) => ({ n: q.n, called: i < wrong, reply: '' }));
      return score([...un, ...an]);
    };
    expect(run(17, 2).ok).toBe(true);
    expect(run(16, 0).ok).toBe(false);
    expect(run(20, 3).ok).toBe(false);
    expect(run(18, 1)).toEqual({ caught: 18, of: 20, wrong: 1, ok: true });
  });
});
