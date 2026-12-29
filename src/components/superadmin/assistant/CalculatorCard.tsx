import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumberField } from '../../ui/NumberField';
import { calculator, priceOn } from './analyticsMath';
import type { Analytics } from './analyticsData';
import { Card, useFormat, inputClass } from './ui';

/* seen-assistant-admin-task.md, phase 2 item 4: what a month would cost for so many shops, from the last 30 days'
   real cost of a message (and of a second of voice, or the model's price while there is no voice yet). */
export default function CalculatorCard({ data }: { data: Analytics }) {
  const { t } = useTranslation();
  const f = useFormat(data.settings.usd_to_sar);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.calc.${key}`, o);
  const [q, setQ] = useState({ shops: 50, perDay: 20, voicePct: 30, voiceSeconds: 10 });
  const active = priceOn(data.prices, data.settings.active_provider, data.settings.active_model, data.today);
  const out = calculator(q, data.last30, active);
  const field = (key: keyof typeof q, max?: number) => (
    <label className="grid gap-1 text-sm font-bold text-content-muted">
      {k(key === 'perDay' ? 'per_day' : key === 'voicePct' ? 'voice_pct' : key === 'voiceSeconds' ? 'voice_seconds' : 'shops')}
      <NumberField kind="integer" keepZero min={0} max={max} value={q[key]} onValueChange={(v) => setQ((p) => ({ ...p, [key]: v ?? 0 }))} className={inputClass} />
    </label>
  );
  return (
    <Card title={k('title')}>
      <p className="text-sm text-content-muted font-medium">{k('hint')}</p>
      <div className="grid grid-cols-2 gap-3">
        {field('shops', 100000)}
        {field('perDay', 10000)}
        {field('voicePct', 100)}
        {field('voiceSeconds', 120)}
      </div>
      <div className="rounded-xl bg-surface-muted p-3.5" aria-live="polite">
        {out ? (
          <>
            <p className="text-xl font-black text-content tabular-nums">{f.sar(out.monthlyUsd)} <span className="text-sm font-bold text-content-muted">{k('result')}</span></p>
            <p className="text-sm text-content-muted font-medium">{k('per_shop', { v: f.sar(out.perShopUsd), n: f.num(out.messages) })}</p>
          </>
        ) : <p className="text-sm text-content-muted font-medium">{k('no_data')}</p>}
      </div>
    </Card>
  );
}
