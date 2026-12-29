import React, { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic } from 'lucide-react';
import { daily } from './analyticsMath';
import type { TabProps } from './analyticsData';
import { Card, Kpis, Bars, useFormat } from './ui';
import { ChartBox } from './OverviewTab';

const DailyChart = React.lazy(() => import('./DailyChart'));

/* seen-assistant-admin-task.md, phase 2 item 6 and founder question 8: the voice messages' count, length, result
   and cost -- never the voice itself, which is not kept. Until voice messages are on, the tab says so. */
export default function VoiceTab({ data, from, to }: TabProps) {
  const { t } = useTranslation();
  const f = useFormat(data.settings.usd_to_sar);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.voice.${key}`, o);
  const voice = data.rows.filter((r) => r.kind === 'transcribe');
  const calls = voice.reduce((s, r) => s + (Number(r.calls) || 0), 0);
  const failed = voice.reduce((s, r) => s + (Number(r.failed_calls) || 0), 0);
  const seconds = voice.reduce((s, r) => s + (Number(r.audio_seconds) || 0), 0);
  const cost = voice.reduce((s, r) => s + (Number(r.cost_usd) || 0), 0);

  if (!calls && !(data.last30.voice_calls > 0)) {
    return (
      <div className="bg-surface rounded-2xl border border-border p-8 text-center space-y-2" role="status">
        <Mic className="mx-auto text-content-muted" size={28} aria-hidden />
        <p className="font-black text-content">{k('not_started')}</p>
        <p className="text-sm text-content-muted font-medium max-w-prose mx-auto">{k('not_started_hint')}</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Kpis items={[
        { label: k('count'), value: f.num(calls) },
        { label: k('duration'), value: k('minutes', { v: f.num(seconds / 60, 1) }), note: k('avg', { v: f.num(calls ? seconds / calls : 0, 1) }) },
        { label: k('cost'), value: f.sar(cost) },
        { label: k('per_minute'), value: seconds ? f.halala(cost / (seconds / 60)) : '—', note: k('per_minute_hint') },
      ]} />
      <div className="grid grid-cols-1 main-1024:grid-cols-3 gap-4">
        <Card title={k('daily')} className="main-1024:col-span-2">
          <Suspense fallback={<ChartBox />}>
            <DailyChart data={daily(voice, from, to, (r) => Number(r.calls) || 0)} series={['voice']} format={(v) => f.num(v)} dayLabel={f.day} />
          </Suspense>
        </Card>
        <Card title={k('result')}>
          <Bars items={[[k('understood'), calls - failed], [k('failed'), failed]]} format={(v) => f.num(v)} />
        </Card>
      </div>
    </div>
  );
}
