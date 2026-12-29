import { useTranslation } from 'react-i18next';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import type { Group } from './analyticsMath';

/* seen-assistant-admin-task.md, phase 2 item 10: a bar a day, stacked by group, in its own chunk (recharts is
   heavy; the tabs load this with React.lazy). Blue for the replies, orange for the voice. The same numbers
   are in a table under it, for a screen reader and for whoever wants the figures. */

export interface DayPoint { day: string; replies: number; voice: number; tests: number }
const FILL: Record<Group, string> = { replies: 'var(--chart-replies)', voice: 'var(--chart-voice)', tests: 'var(--chart-tests)' };

export default function DailyChart({ data, series, format, dayLabel }: {
  data: DayPoint[]; series: Group[]; format: (v: number) => string; dayLabel: (d: string) => string;
}) {
  const { t } = useTranslation();
  const name = (g: Group) => t(`saas.assistant_centre.series.${g}`);
  const shown = series.filter((g) => data.some((d) => d[g] > 0));
  const keys = shown.length ? shown : series.slice(0, 1);
  return (
    <div className="space-y-2">
      {keys.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-content-muted font-bold">
          {keys.map((g) => (
            <li key={g} className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: FILL[g] }} aria-hidden />{name(g)}</li>
          ))}
        </ul>
      )}
      <div className="h-56 w-full" dir="ltr" role="img" aria-label={t('saas.assistant_centre.chart.alt')}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: 'var(--content-muted)', fontSize: 14 }}
              tickFormatter={(d: string) => String(Number(d.slice(8, 10)))} minTickGap={8} />
            <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: 'var(--content-muted)', fontSize: 14 }} tickFormatter={(v: number) => format(v)} />
            <Tooltip cursor={{ fill: 'var(--surface-muted)' }} labelFormatter={(d) => dayLabel(String(d))}
              formatter={(v, k) => [format(Number(v)), name(k as Group)]}
              contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 14 }} />
            {keys.map((g, i) => (
              <Bar key={g} dataKey={g} stackId="a" fill={FILL[g]} maxBarSize={24} radius={i === keys.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary className="text-sm font-bold text-content-muted cursor-pointer">{t('saas.assistant_centre.chart.as_table')}</summary>
        <table className="w-full text-sm mt-2">
          <thead>
            <tr className="text-content-muted">
              <th className="text-start font-bold py-1.5">{t('saas.assistant_centre.chart.day')}</th>
              {keys.map((g) => <th key={g} className="text-end font-bold py-1.5">{name(g)}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.day} className="border-t border-border/60">
                <td className="py-1.5">{dayLabel(d.day)}</td>
                {keys.map((g) => <td key={g} className="py-1.5 text-end tabular-nums">{format(d[g])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
