import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { primaryClass } from './ui';
import UnansweredTopic from './UnansweredTopic';
import { STATUSES, useUnanswered, type Status } from './unansweredData';

/* seen-assistant-admin-task.md, phase 4: «ما رد عليها» -- each question Salem couldn't answer, grouped by topic,
   the new ones first. Questions from before this was published never show (the table starts with it). */
type Filter = Status | 'all';

export default function UnansweredTab() {
  const { t } = useTranslation();
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.unanswered.${key}`, o);
  const q = useUnanswered();
  const [filter, setFilter] = useState<Filter>('new');

  if (q.isLoading) return <div className="h-64 rounded-2xl bg-surface-muted animate-pulse" aria-hidden />;
  if (q.isError || !q.data) {
    return (
      <div className="bg-surface rounded-2xl border border-border p-8 text-center space-y-3" role="alert">
        <p className="font-black text-content">{t('saas.assistant_centre.load_failed')}</p>
        <button type="button" className={primaryClass} onClick={() => void q.refetch()}>{t('saas.assistant_centre.retry')}</button>
      </div>
    );
  }
  const topics = q.data.topics;
  const shown = filter === 'all' ? topics : topics.filter((x) => x.status === filter);
  const count = (f: Filter) => (f === 'all' ? topics.length : topics.filter((x) => x.status === f).length);

  return (
    <div className="space-y-4">
      <p className="text-sm text-content-muted font-medium">{k('intro')}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={k('filter_label')}>
        {([...STATUSES, 'all'] as Filter[]).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={cn('min-h-11 px-4 rounded-full text-sm font-black border transition-colors',
              filter === f ? 'bg-brand text-white border-brand' : 'bg-surface text-content border-border hover:bg-surface-muted')}>
            {f === 'all' ? k('all') : k(`status.${f}`)} ({count(f)})
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="bg-surface rounded-2xl border border-border p-8 text-center text-content-muted font-bold">{filter === 'new' ? k('none_new') : k('none')}</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((topic) => <UnansweredTopic key={topic.id} topic={topic} others={topics.filter((o) => o.id !== topic.id)} />)}
        </ul>
      )}
    </div>
  );
}
