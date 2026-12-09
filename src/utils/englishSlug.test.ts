import { describe, expect, test } from 'vitest';
import { isEnglishSlug, suggestEnglishSlug } from './englishSlug';

// seen-english-urls-task.md, decisions 2 and 4: an article's address is small English letters,
// digits and dashes; the blog screen suggests one from the Arabic title by its meaning.
describe('isEnglishSlug', () => {
  test('small English letters, digits and single dashes', () => {
    for (const slug of ['how-to-measure-a-thobe', 'thobe-length-2cm-loss', '4-monthly-numbers', 'a']) expect(isEnglishSlug(slug), slug).toBe(true);
  });

  test('nothing else', () => {
    for (const slug of ['', 'طريقة-أخذ-المقاس', 'How-To', 'how to', 'how--to', '-how', 'how-', 'how_to', 'how/to', '../x', 'how.md', 'café', 'x'.repeat(81), 12, null, undefined]) {
      expect(isEnglishSlug(slug), String(slug)).toBe(false);
    }
  });

  test('the blog\'s own pages are not an article\'s address', () => {
    for (const slug of ['category', 'search', 'og']) expect(isEnglishSlug(slug), slug).toBe(false);
  });
});

describe('suggestEnglishSlug', () => {
  test('the words it knows, by their meaning and in their order', () => {
    expect(suggestEnglishSlug('كيف تفتح محل خياطة رجالي في السعودية؟')).toBe('how-to-opening-tailor-shop-mens');
    expect(suggestEnglishSlug('مقاسات الثوب الرجالي: دليل صاحب المحل')).toBe('measurements-thobe-mens-guide-shop-owner');
    expect(suggestEnglishSlug('الفوترة الإلكترونية لمحلات الخياطة')).toBe('e-invoicing-shops-tailoring');
    expect(suggestEnglishSlug('طلبات العيد ورمضان')).toBe('orders-eid-ramadan');
  });

  test('what it gives is always an address, six words at the most, or nothing', () => {
    const titles = ['2 سانتي: وين تضيع في الثوب؟', 'رمز QR في فاتورة محل الخياطة: ايش يعني ومتى يكفي؟', '٤ أرقام لازم يعرفها صاحب محل الخياطة آخر كل شهر', 'الواتساب في محل الخياطة', 'ثَوْب العِيد', '!!! ???', '', 'كلمات ما يعرفها أبدا'];
    for (const title of titles) {
      const slug = suggestEnglishSlug(title);
      if (slug !== '') expect(isEnglishSlug(slug), `${title} -> ${slug}`).toBe(true);
      expect(slug.split('-').length, title).toBeLessThanOrEqual(6);
    }
    expect(suggestEnglishSlug('!!! ???')).toBe('');
    expect(suggestEnglishSlug('٤ أرقام')).toBe('4-numbers');
    expect(suggestEnglishSlug('ثَوْب العِيد')).toBe('thobe-eid');
  });

  test('a word said twice in a row is written once, and Arabic letters are never spelled in English ones', () => {
    expect(suggestEnglishSlug('خياطة وتفصيل')).toBe('tailoring');
    expect(suggestEnglishSlug('الجبزور')).toBe('');
  });
});
