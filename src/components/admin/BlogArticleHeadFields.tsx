import React from 'react';
import { ANSWER_WORDS, countWords } from '../../../scripts/blog/answerRule';
import { isEnglishSlug, suggestEnglishSlug } from '../../utils/englishSlug';

/**
 * The top of the article form, out of AdminBlogEditor.tsx: the title and the
 * description (moved as they were), and the two optional fields of
 * seen-aeo-ai-search-task.md, phase 3 -- the direct answer shown under the
 * article's title, and the day its text last changed.
 *
 * And the article's address (seen-english-urls-task.md, decision 4): English,
 * suggested from the title while the writer has not typed one of their own,
 * and theirs to change before the first save. A saved article keeps its address.
 */
interface HeadFields { title: string; metaDescription: string; answer: string; slug: string }
const LABEL = 'block text-sm font-bold text-content-muted mb-1.5';

export function BlogArticleHeadFields({ form, fieldClass, slugLocked, onChange }: {
  form: HeadFields;
  fieldClass: string;
  /** An article that is saved already: its address is shown and not changed. */
  slugLocked: boolean;
  onChange: (patch: Partial<HeadFields>) => void;
}) {
  const words = countWords(form.answer);
  const outside = words > 0 && (words < ANSWER_WORDS.min || words > ANSWER_WORDS.max);
  // The address follows the title for as long as it is still the title's own suggestion.
  const follows = !slugLocked && form.slug === suggestEnglishSlug(form.title);
  const badSlug = !slugLocked && form.slug !== '' && !isEnglishSlug(form.slug);
  return (
    <>
      <div className="main-720:col-span-2">
        <label htmlFor="admin-blog-title" className={LABEL}>العنوان</label>
        <input
          id="admin-blog-title"
          className={fieldClass}
          value={form.title}
          onChange={e => onChange({ title: e.target.value, ...(follows ? { slug: suggestEnglishSlug(e.target.value) } : {}) })}
        />
      </div>

      <div className="main-720:col-span-2">
        <label htmlFor="admin-blog-slug" className={LABEL}>الرابط (بالإنجليزي)</label>
        <input
          id="admin-blog-slug"
          dir="ltr"
          className={fieldClass}
          value={form.slug}
          disabled={slugLocked}
          aria-invalid={badSlug}
          aria-describedby="admin-blog-slug-hint"
          placeholder="how-to-measure-a-thobe"
          onChange={e => onChange({ slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
        />
        <p id="admin-blog-slug-hint" className={badSlug ? 'mt-1 text-sm font-bold text-danger' : 'mt-1 text-sm text-content-muted'} aria-live="polite">
          {slugLocked
            ? 'رابط المقالة ما يتغيّر بعد حفظها.'
            : badSlug
              ? 'حروف إنجليزية صغيرة وأرقام وشرطة بس، بدون مسافات.'
              : 'اقتراح من العنوان، وتقدر تعدّله قبل الحفظ: من 3 إلى 6 كلمات إنجليزية بينها شرطة. بعد الحفظ ما يتغيّر.'}
          {form.slug && !badSlug ? <bdi dir="ltr" className="ms-1">seentech.io/blog/{form.slug}</bdi> : null}
        </p>
      </div>

      <div className="main-720:col-span-2">
        <label htmlFor="admin-blog-meta" className={LABEL}>الوصف التعريفي</label>
        <textarea
          id="admin-blog-meta"
          className={fieldClass}
          rows={3}
          value={form.metaDescription}
          onChange={e => onChange({ metaDescription: e.target.value })}
        />
      </div>

      <div className="main-720:col-span-2">
        <label htmlFor="admin-blog-answer" className={LABEL}>الجواب المباشر (اختياري)</label>
        <textarea
          id="admin-blog-answer"
          className={fieldClass}
          rows={3}
          value={form.answer}
          aria-describedby="admin-blog-answer-hint"
          onChange={e => onChange({ answer: e.target.value })}
        />
        <p id="admin-blog-answer-hint" className="mt-1 text-sm text-content-muted">
          يجاوب سؤال المقالة في فقرة وحدة، ويظهر في صندوق أول المقالة.{' '}
          <span className={outside ? 'font-bold text-danger' : undefined} aria-live="polite">
            {words} كلمة، والمطلوب من {ANSWER_WORDS.min} إلى {ANSWER_WORDS.max}.
          </span>
        </p>
      </div>
    </>
  );
}

export function BlogUpdatedDateField({ value, fieldClass, onChange }: { value: string; fieldClass: string; onChange: (value: string) => void }) {
  return (
    <div>
      <label htmlFor="admin-blog-updated-date" className={LABEL}>تاريخ آخر تحديث (اختياري)</label>
      <input
        id="admin-blog-updated-date"
        type="date"
        className={fieldClass}
        value={value}
        onChange={e => onChange(e.target.value)}
      />
    </div>
  );
}
