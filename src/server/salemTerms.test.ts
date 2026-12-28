import { describe, it, expect } from 'vitest';
import { SALEM_TERMS, salemTermsBlock } from './salemTerms';

// seen-salem-employee-task.md, «المصطلحات»: the shop's own words, in one file.
describe('salemTerms', () => {
  it('has the words from the team sheet', () => {
    const says = SALEM_TERMS.map((t) => t.say);
    for (const w of ['زبون', 'المعلم', 'القصاص', 'طاقة', 'العربون', 'إنش', 'كرت الشغل', 'قماش من برة', 'مسبل', 'كرمشة', 'الحشوة']) {
      expect(says).toContain(w);
    }
  });

  it('a men\'s tailoring shop gets every word, the ones he only understands, and the ones to check first', () => {
    const block = salemTermsBlock('mens_tailoring');
    expect(block).toContain('زبون بدل عميل');
    expect(block).toContain('المعلم بدل الخياط الرئيسي');
    expect(block).toContain('القصاص بدل موظف القص');
    expect(block).toContain('دشداشة');
    expect(block).toContain('الجبزور');
  });

  it('a ready-made shop never hears معلم, قصاص, طاقة or عربون', () => {
    const block = salemTermsBlock('ready_made');
    expect(block).toContain('زبون بدل عميل');
    for (const w of ['المعلم', 'القصاص', 'طاقة', 'العربون', 'الجبزور']) expect(block).not.toContain(w);
  });

  it('another tailoring shop keeps the fabric words but not معلم and قصاص', () => {
    const block = salemTermsBlock('womens_tailoring');
    expect(block).toContain('طاقة بدل لفة قماش');
    expect(block).toContain('العربون بدل الدفعة المقدمة');
    expect(block).not.toContain('المعلم');
    expect(block).not.toContain('القصاص');
  });

  it('screen names stay as written', () => {
    expect(salemTermsBlock('mens_tailoring')).toContain('أسماء الشاشات');
  });

  it('the block itself has no « » or bullets (the model copies what it sees)', () => {
    for (const v of ['mens_tailoring', 'ready_made', 'abayas']) {
      const block = salemTermsBlock(v);
      expect(block).not.toMatch(/[«»•*]/);
      expect(block).not.toMatch(/^\s*-/m);
    }
  });
});
