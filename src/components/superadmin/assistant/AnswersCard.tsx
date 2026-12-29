import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Trash2 } from 'lucide-react';
import { useToast } from '../../../contexts/ToastContext';
import { useConfirm } from '../../../contexts/ConfirmContext';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { Card, buttonClass, inputClass, primaryClass } from './ui';
import { useAnswers, useUnansweredActions, type Answer } from './unansweredData';

/* seen-assistant-admin-task.md, phase 4 item 8: the answers taught from «ما رد عليها», in every shop's instructions.
   Edited and deleted here; with how many tokens they add to every message. At most 50, each 500 letters. */
function Row({ a }: { a: Answer }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { confirm } = useConfirm();
  const act = useUnansweredActions();
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.answers.${key}`, o);
  const [editing, setEditing] = useState(false);
  const [question, setQuestion] = useState(a.question);
  const [answer, setAnswer] = useState(a.answer);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await work(); toast.success(done); setEditing(false); } catch (err) { toast.error(getFriendlyErrorMessage(err)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (await confirm({ title: k('delete_title'), description: k('delete_desc'), danger: true })) await run(() => act.deleteAnswer(a.id), k('deleted'));
  };
  if (editing) {
    return (
      <li className="py-3">
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => act.editAnswer(a.id, question, answer), k('saved')); }}>
          <input className={inputClass} aria-label={k('question')} value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} required />
          <textarea className={`${inputClass} h-auto min-h-24 py-2`} aria-label={k('answer')} value={answer} maxLength={500} onChange={(e) => setAnswer(e.target.value)} required />
          <div className="flex gap-2">
            <button type="submit" className={primaryClass} disabled={busy}>{k('save')}</button>
            <button type="button" className={buttonClass} onClick={() => setEditing(false)}>{k('cancel')}</button>
          </div>
        </form>
      </li>
    );
  }
  return (
    <li className="py-3 flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-black text-content break-words">{a.question}</p>
        <p className="text-sm text-content-muted font-medium break-words">{a.answer}</p>
      </div>
      <div className="flex gap-1 shrink-0">
        <button type="button" className="size-11 inline-flex items-center justify-center rounded-xl hover:bg-surface-muted text-content-muted"
          aria-label={k('edit', { q: a.question })} onClick={() => setEditing(true)}><Pencil size={16} /></button>
        <button type="button" className="size-11 inline-flex items-center justify-center rounded-xl hover:bg-danger/10 text-danger" disabled={busy}
          aria-label={k('delete', { q: a.question })} onClick={() => void remove()}><Trash2 size={16} /></button>
      </div>
    </li>
  );
}

export default function AnswersCard() {
  const { t } = useTranslation();
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.answers.${key}`, o);
  const q = useAnswers();
  const items = q.data?.items ?? [];
  return (
    <Card title={k('title')}>
      <p className="text-sm text-content-muted font-medium">{k('summary', { n: items.length, max: q.data?.max ?? 50, tokens: q.data?.tokens ?? 0 })}</p>
      {q.isError ? <p className="text-sm text-danger font-bold">{t('saas.assistant_centre.load_failed')}</p>
        : !items.length ? <p className="text-sm text-content-muted font-medium">{k('none')}</p>
        : <ul className="divide-y divide-border/60">{items.map((a) => <Row key={a.id} a={a} />)}</ul>}
    </Card>
  );
}
