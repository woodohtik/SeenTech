import { useTranslation } from 'react-i18next';
import { localeOf } from '../../../lib/direction';

/* seen-assistant-admin-task.md, phase 3 item 7: what the test before saving cost -- its tokens, its time, and its
   cost as the database recorded it (unknown, not 0, for a model with no price). */
export interface TestSummary { inputTokens: number | null; cachedTokens: number | null; outputTokens: number | null; ms: number; costUsd: number | null }

export default function TestStats({ s, rate }: { s: TestSummary; rate: number }) {
  const { t, i18n } = useTranslation();
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.test.${key}`, o);
  const num = (v: number, d = 0) => new Intl.NumberFormat(localeOf(i18n.language), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const items = [
    k('tokens', { input: num(s.inputTokens ?? 0), cached: num(s.cachedTokens ?? 0), output: num(s.outputTokens ?? 0) }),
    s.costUsd === null ? k('cost_unknown') : k('cost', { v: num(s.costUsd * rate * 100, 3) }),
    k('time', { v: num(s.ms / 1000, 1) }),
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-content-muted font-bold" aria-label={k('label')}>
      {items.map((x) => <li key={x}>{x}</li>)}
    </ul>
  );
}
