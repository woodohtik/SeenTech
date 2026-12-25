import { describe, expect, it } from 'vitest';
import { findMatches, normalizeForSearch } from './searchText';

// seen-salem-chat-round2-task.md, item 6: the search ignores (أ إ آ ا), (ة ه) and (ى ي); the places it
// finds are the original text's, so the highlight sits on the right letters.
describe('searchText', () => {
  it('one letter for one letter, so places match the original', () => {
    const s = 'أحمد والفاتورة إلى';
    expect(normalizeForSearch(s)).toHaveLength(s.length);
    expect(normalizeForSearch(s)).toBe('احمد والفاتوره الي');
  });

  it('«احمد» finds «أحمد», «الفاتوره» finds «الفاتورة», at the right places', () => {
    const text = 'طلب أحمد جاهز، والفاتورة مع أحمد';
    expect(findMatches(text, 'احمد')).toEqual([{ start: 4, end: 8 }, { start: 28, end: 32 }]);
    expect(text.slice(4, 8)).toBe('أحمد');
    expect(findMatches(text, 'الفاتوره')).toEqual([{ start: 16, end: 24 }]);
    expect(text.slice(16, 24)).toBe('الفاتورة');
  });

  it('ى and ي, and case in English; an empty query finds nothing', () => {
    expect(findMatches('مصطفى', 'مصطفي')).toEqual([{ start: 0, end: 5 }]);
    expect(findMatches('Order 151', 'order')).toEqual([{ start: 0, end: 5 }]);
    expect(findMatches('أي شي', '  ')).toEqual([]);
  });
});
