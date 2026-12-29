import { useTranslation } from 'react-i18next';
import { totals, breakdown } from './analyticsMath';
import type { TabProps } from './analyticsData';
import { Card, Kpis, Alert, useFormat } from './ui';
import CalculatorCard from './CalculatorCard';
import BillCard from './BillCard';
import PricesCard from './PricesCard';

/* seen-assistant-admin-task.md, phase 2 items 4-5: the tokens and where the money goes, each line at the price of
   its day; the calculator; the provider's bill next to ours; the prices and the exchange rate. */
export default function CostTab({ data }: TabProps) {
  const { t } = useTranslation();
  const f = useFormat(data.settings.usd_to_sar);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.${key}`, o);
  const sum = totals(data.rows);
  const split = breakdown(data.rows, data.prices);
  const messages = data.messages.reduce((s, m) => s + (Number(m.count) || 0), 0);
  const chat = data.rows.filter((r) => r.kind === 'chat');
  const chatTokens = chat.reduce((s, r) => s + (Number(r.input_tokens) || 0) + (Number(r.cached_tokens) || 0) + (Number(r.output_tokens) || 0), 0);
  const cacheShare = sum.input + sum.cached > 0 ? (sum.cached / (sum.input + sum.cached)) * 100 : 0;

  return (
    <div className="space-y-4">
      <Kpis items={[
        { label: k('cost.tokens'), value: f.tokens(split.tokens) },
        { label: k('cost.per_message'), value: messages ? f.num(chatTokens / messages) : '—', note: k('cost.per_message_hint') },
        { label: k('cost.from_cache'), value: `${f.num(cacheShare)}%`, note: k('cost.from_cache_hint') },
        { label: k('cost.cost'), value: f.sar(sum.cost), note: f.usd(sum.cost, 4) },
      ]} />
      <Card title={k('cost.where')}>
        {split.unpricedTokens > 0 && <Alert tone="red" title={k('alerts.red')}>{k('cost.unpriced_tokens', { n: f.num(split.unpricedTokens) })}</Alert>}
        <table className="w-full text-sm">
          <thead>
            <tr className="text-content-muted">
              <th className="text-start font-bold py-2">{k('cost.type')}</th>
              <th className="text-end font-bold py-2">{k('cost.tokens_col')}</th>
              <th className="text-end font-bold py-2 hidden main-640:table-cell">{k('cost.per_million')}</th>
              <th className="text-end font-bold py-2">{k('cost.cost')}</th>
              <th className="text-end font-bold py-2 hidden main-640:table-cell">{k('cost.share')}</th>
            </tr>
          </thead>
          <tbody>
            {split.lines.map((l) => (
              <tr key={l.key} className="border-t border-border/60 align-top">
                <td className="py-2 pe-2 font-medium text-content">{k(`cost.lines.${l.key}`)}</td>
                <td className="py-2 text-end tabular-nums whitespace-nowrap ps-2">{f.tokens(l.tokens)}</td>
                <td className="py-2 text-end tabular-nums whitespace-nowrap ps-2 hidden main-640:table-cell">{l.tokens ? f.usd((l.cost / l.tokens) * 1e6, 3) : '—'}</td>
                <td className="py-2 text-end tabular-nums whitespace-nowrap ps-2">{f.sar(l.cost)}</td>
                <td className="py-2 text-end tabular-nums whitespace-nowrap ps-2 hidden main-640:table-cell">{split.cost > 0 ? `${f.num((l.cost / split.cost) * 100)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-border font-black">
              <td className="py-2">{k('cost.total')}</td>
              <td className="py-2 text-end tabular-nums whitespace-nowrap ps-2">{f.tokens(split.tokens)}</td>
              <td className="hidden main-640:table-cell" />
              <td className="py-2 text-end tabular-nums whitespace-nowrap ps-2">{f.sar(split.cost)}</td>
              <td className="py-2 text-end hidden main-640:table-cell">100%</td>
            </tr>
          </tfoot>
        </table>
      </Card>
      <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4">
        <CalculatorCard data={data} />
        <BillCard data={data} />
      </div>
      <PricesCard data={data} />
    </div>
  );
}
