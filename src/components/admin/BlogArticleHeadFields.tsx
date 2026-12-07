import React from 'react';
import { ANSWER_WORDS, countWords } from '../../../scripts/blog/answerRule';

/**
 * The top of the article form, out of AdminBlogEditor.tsx: the title and the
 * description (moved as they were), and the two optional fields of
 * seen-aeo-ai-search-task.md, phase 3 -- the direct answer shown under the
 * article's title, and the day its text last changed.
 */
interface HeadFields { title: string; metaDescription: string; answer: string }
const LABEL = 'block text-sm font-bold text-content-muted mb-1.5';

export function BlogArticleHeadFields({ form, fieldClass, onChange }: {
  form: HeadFields;
  fieldClass: string;
  onChange: (patch: Partial<HeadFields>) => void;
}) {
  const words = countWords(form.answer);
  const outside = words > 0 && (words < ANSWER_WORDS.min || words > ANSWER_WORDS.max);
  return (
    <>
      <div className="main-720:col-span-2">
        <label htmlFor="admin-blog-title" className={LABEL}>العنوان</label>
        <input
          id="admin-blog-title"
          className={fieldClass}
          value={form.title}
          onChange={e => onChange({ title: e.target.value })}
        />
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
