import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, GraduationCap, GitMerge } from 'lucide-react';
import { localeOf } from '../../../lib/direction';
import { useToast } from '../../../contexts/ToastContext';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { SmartSelect } from '../../ui/SmartSelect';
import { buttonClass, inputClass, primaryClass } from './ui';
import { STATUSES, topicAsTask, useUnansweredActions, type Status, type Topic } from './unansweredData';

/* seen-assistant-admin-task.md, phase 4: one topic of «ما رد عليها» -- its count, reason and examples, and what
   the founder does with it: a status, a merge, «علّمه الجواب» (explanations only), «انسخها كمهمة». */
export default function UnansweredTopic({ topic, others }: { topic: Topic; others: Topic[] }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const act = useUnansweredActions();
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.unanswered.${key}`, o);
  const [teaching, setTeaching] = useState(false);
  const [question, setQuestion] = useState(topic.examples.find((e) => e.question)?.question ?? topic.topic);
  const [answer, setAnswer] = useState('');
  const [into, setInto] = useState('');
  const [busy, setBusy] = useState(false);
  const when = (iso: string) => new Date(iso).toLocaleString(localeOf(i18n.language), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await work(); toast.success(done); } catch (err) { toast.error(getFriendlyErrorMessage(err)); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(topicAsTask(topic, t)); toast.success(k('copied')); } catch { toast.error(k('copy_failed')); }
  };
  const examples = topic.examples.filter((e) => e.question);

  return (
    <li className="bg-surface rounded-2xl border border-border p-4 space-y-3" data-topic={topic.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h3 className="font-black text-content break-words">{topic.topic}</h3>
          <p className="text-sm text-content-muted font-bold">
            {k('asked', { n: topic.asked, shops: topic.shops })} · {k(`reasons.${topic.reason}`)} · {k('last', { when: when(topic.last_at) })}
          </p>
        </div>
        {topic.came_back && <span className="text-sm font-black rounded-full px-3 py-1 bg-[var(--seen-warning-bg)] text-warning">{k('came_back')}</span>}
      </div>

      {examples.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm font-black text-brand min-h-11 flex items-center">{k('examples', { n: examples.length })}</summary>
          <ul className="space-y-2 mt-1">
            {examples.map((e, i) => (
              <li key={`${e.at}-${i}`} className="bg-surface-muted rounded-xl p-3 space-y-1 text-sm">
                <p className="font-bold text-content break-words">{e.question}</p>
                {e.reply && <p className="text-content-muted font-medium break-words">{k('salem_said', { reply: e.reply })}</p>}
                <p className="text-content-muted font-medium">{when(e.at)}{e.page ? ` · ${e.page}` : ''} · {k(`input.${e.input}`)}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="w-44">
          <SmartSelect label={k('status_label')} value={topic.status} disabled={busy}
            onChange={(v) => void run(() => act.setStatus(topic.id, v as Status), k('status_saved'))}
            options={STATUSES.map((s) => ({ value: s, label: k(`status.${s}`) }))} />
        </div>
        {topic.reason === 'no_explain' && (
          <button type="button" className={buttonClass} aria-expanded={teaching} onClick={() => setTeaching((v) => !v)}><GraduationCap size={16} />{k('teach')}</button>
        )}
        <button type="button" className={buttonClass} onClick={() => void copy()}><Copy size={16} />{k('copy_task')}</button>
        {others.length > 0 && (
          <div className="flex items-end gap-2">
            <div className="w-56">
              <SmartSelect label={k('merge_into')} value={into} onChange={setInto} placeholder={k('merge_pick')}
                options={others.map((o) => ({ value: o.id, label: o.topic }))} />
            </div>
            <button type="button" className={buttonClass} disabled={!into || busy} onClick={() => void run(() => act.merge(topic.id, into), k('merged'))}>
              <GitMerge size={16} />{k('merge')}
            </button>
          </div>
        )}
      </div>

      {teaching && (
        <form className="grid gap-2 border-t border-border pt-3" onSubmit={(e) => {
          e.preventDefault();
          void run(async () => { await act.teach(topic.id, question, answer); setTeaching(false); setAnswer(''); }, k('taught'));
        }}>
          <label className="grid gap-1 text-sm font-bold text-content-muted">
            {k('teach_question')}
            <input className={inputClass} value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} required />
          </label>
          <label className="grid gap-1 text-sm font-bold text-content-muted">
            {k('teach_answer')}
            <textarea className={`${inputClass} h-auto min-h-24 py-2`} value={answer} maxLength={500} onChange={(e) => setAnswer(e.target.value)} required />
            <span className="font-medium">{k('teach_hint', { n: answer.length })}</span>
          </label>
          <div><button type="submit" className={primaryClass} disabled={busy || !answer.trim() || !question.trim()}>{k('teach_save')}</button></div>
        </form>
      )}
    </li>
  );
}
