import React, { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { totals, daily, topShops, forecast, upcomingPrices } from './analyticsMath';
import type { TabProps } from './analyticsData';
import { Card, Kpis, Bars, Alert, useFormat } from './ui';

const DailyChart = React.lazy(() => import('./DailyChart'));
export const ChartBox = () => <div className="h-56 rounded-xl bg-surface-muted animate-pulse" aria-hidden />;

/* seen-assistant-admin-task.md, phase 2 item 3: the period's cost, the month's forecast, the messages, the
   cost of a message, the cost each day (replies, voice, tests), and the shops that cost most. */
export default function OverviewTab({ data, from, to, tenant }: TabProps) {
  const { t } = useTranslation();
  const f = useFormat(data.settings.usd_to_sar);
  const sum = totals(data.rows);
  const messages = data.messages.reduce((s, m) => s + (Number(m.count) || 0), 0);
  const fc = forecast(data.month);
  const upcoming = upcomingPrices(data.prices, data.today);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.${key}`, o);

  return (
    <div className="space-y-4">
      <Alerts data={data} from={from} unpriced={sum.unpriced} upcoming={upcoming} />
      <Kpis items={[
        { label: k('overview.cost'), value: f.sar(sum.cost), note: f.usd(sum.cost, 4) },
        { label: k('overview.forecast'), value: fc === null ? '—' : f.sar(fc),
          note: fc === null ? k('overview.forecast_wait') : tenant ? k('overview.forecast_shop') : k('overview.forecast_all') },
        { label: k('overview.messages'), value: f.num(messages), note: k('overview.voice_of', { n: f.num(sum.callsByGroup.voice) }) },
        { label: k('overview.per_message'), value: messages ? f.halala(sum.cost / messages) : '—', note: k('overview.per_message_hint') },
      ]} />
      <div className="grid grid-cols-1 main-1024:grid-cols-3 gap-4">
        <Card title={k('overview.chart')} className="main-1024:col-span-2">
          <Suspense fallback={<ChartBox />}>
            <DailyChart data={daily(data.rows, from, to, (r) => Number(r.cost_usd) || 0)} series={['replies', 'voice', 'tests']}
              format={(v) => f.num(v * data.settings.usd_to_sar, 2)} dayLabel={f.day} />
          </Suspense>
        </Card>
        <Card title={k('overview.top')}>
          <Bars items={topShops(data.rows, 6).map((s) => [s.name, s.cost])} format={f.sar} empty={k('overview.top_empty')} />
        </Card>
      </div>
    </div>
  );
}

/** What needs the founder's eye: calls with no price (criterion 6), a price about to change, measuring's first day. */
function Alerts({ data, from, unpriced, upcoming }: { data: TabProps['data']; from: string; unpriced: number; upcoming: ReturnType<typeof upcomingPrices> }) {
  const { t } = useTranslation();
  const f = useFormat(data.settings.usd_to_sar);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.${key}`, o);
  const active = data.settings.active_model;
  const items: React.ReactNode[] = [];
  if (unpriced > 0) items.push(<Alert key="u" tone="red" title={k('alerts.red')}>{k('alerts.unpriced', { n: f.num(unpriced) })}</Alert>);
  for (const p of upcoming) {
    items.push(
      <Alert key={p.id} tone="warn" title={k('alerts.warn')}>
        {k('alerts.price_change', { model: p.model, date: f.day(p.effective_from) })}{' '}
        {p.model === active ? k('alerts.price_change_active') : k('alerts.price_change_other', { active })}
      </Alert>,
    );
  }
  if (data.measured_from && data.measured_from > from) {
    items.push(<Alert key="m" tone="info">{k('alerts.measured_from', { date: f.day(data.measured_from) })}</Alert>);
  }
  return items.length ? <div className="space-y-2">{items}</div> : null;
}
