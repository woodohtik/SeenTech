import { useTranslation } from 'react-i18next';
import { topics } from './analyticsMath';
import type { TabProps } from './analyticsData';
import { Card, Kpis, Bars, useFormat } from './ui';
import SaaSAssistantFeedback from '../../SaaSAssistantFeedback';

/* seen-assistant-admin-task.md, phase 2 item 7: how satisfied people are (assistant_feedback), how fast Salem
   answers (median and 95%, from each call's line), the replies that failed, what they ask about (the tools Salem
   used, assistant_tool_calls), and the item drafts. The list of ratings moved here from the settings. */
export default function QualityTab({ data }: TabProps) {
  const { t } = useTranslation();
  const f = useFormat(data.settings.usd_to_sar);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.quality.${key}`, o);
  const { up, down } = data.feedback;
  const chat = data.rows.filter((r) => r.kind === 'chat');
  const calls = chat.reduce((s, r) => s + (Number(r.calls) || 0), 0);
  const failed = chat.reduce((s, r) => s + (Number(r.failed_calls) || 0), 0);
  const secs = (ms: number | null) => (ms === null || ms === undefined ? '—' : k('seconds', { v: f.num(ms / 1000, 1) }));
  const { latency: l, drafts: d } = data;
  const left = Math.max(0, d.offered - d.saved - d.cancelled);

  return (
    <div className="space-y-4">
      <Kpis items={[
        { label: k('satisfaction'), value: up + down ? `${f.num((up / (up + down)) * 100)}%` : '—', note: up + down ? k('satisfaction_of', { up: f.num(up), down: f.num(down) }) : k('no_ratings') },
        { label: k('first'), value: l.n ? secs(l.first_p50) : '—', note: l.n ? k('first_hint') : k('no_time') },
        { label: k('whole'), value: l.n ? secs(l.total_p50) : '—', note: l.n && l.total_p95 !== null ? k('whole_hint', { v: f.num(l.total_p95 / 1000, 1) }) : undefined },
        { label: k('failed'), value: calls ? `${f.num((failed / calls) * 100, 1)}%` : '—', note: k('failed_of', { n: f.num(failed), total: f.num(calls) }) },
      ]} />
      <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4">
        <Card title={k('topics')}>
          <Bars items={topics(data.tools).map(([topic, n]) => [k(`topic.${topic}`), n])} format={(v) => f.num(v)} empty={k('topics_empty')} />
        </Card>
        <Card title={k('drafts')}>
          <Bars items={[[k('drafts_offered'), d.offered], [k('drafts_saved'), d.saved], [k('drafts_cancelled'), d.cancelled], [k('drafts_left'), left]]}
            format={(v) => f.num(v)} empty={k('drafts_empty')} />
          <p className="text-sm text-content-muted font-medium">{k('drafts_note')}</p>
        </Card>
      </div>
      <SaaSAssistantFeedback />
    </div>
  );
}
