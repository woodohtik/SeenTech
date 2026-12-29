import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../contexts/ToastContext';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { SmartSelect } from '../../ui/SmartSelect';
import { buttonClass, inputClass, primaryClass } from './ui';
import { REASONS, useUnansweredActions, type Reason } from './unansweredData';

/* seen-assistant-admin-task.md, phase 4 item 4: a «not helpful» rating stays in «الجودة», with a button that puts its
   question in «ما رد عليها» -- with a reason and a general topic the founder picks (no names or numbers). */
export default function MoveToUnanswered({ feedbackId }: { feedbackId: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const act = useUnansweredActions();
  const k = (key: string) => t(`saas.assistant_centre.unanswered.${key}`);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason>('no_explain');
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (done) return <p className="m-0 text-sm font-bold text-success">{k('moved')}</p>;
  if (!open) return <button type="button" className={buttonClass} onClick={() => setOpen(true)}>{k('move')}</button>;
  return (
    <form className="grid gap-2 main-640:grid-cols-[12rem_1fr_auto] items-end" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try { await act.fromRating(feedbackId, reason, topic.trim()); setDone(true); } catch (err) { toast.error(getFriendlyErrorMessage(err)); } finally { setBusy(false); }
    }}>
      <SmartSelect label={k('reason_label')} value={reason} onChange={(v) => setReason(v as Reason)} options={REASONS.map((r) => ({ value: r, label: k(`reasons.${r}`) }))} />
      <label className="grid gap-1 text-sm font-bold text-content-muted">
        {k('topic_label')}
        <input className={inputClass} value={topic} maxLength={40} onChange={(e) => setTopic(e.target.value)} placeholder={k('topic_hint')} required />
      </label>
      <button type="submit" className={primaryClass} disabled={busy || !topic.trim()}>{k('move_save')}</button>
    </form>
  );
}
