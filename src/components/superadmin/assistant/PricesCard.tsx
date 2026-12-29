import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { NumberField } from '../../ui/NumberField';
import { SmartSelect } from '../../ui/SmartSelect';
import { useToast } from '../../../contexts/ToastContext';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { priceOn } from './analyticsMath';
import { addPrice, saveRate, useRefreshAnalytics, type Analytics } from './analyticsData';
import { Card, useFormat, inputClass, buttonClass, primaryClass } from './ui';

/* seen-assistant-admin-task.md, phase 2 item 4 and founder questions 2-3: the prices by the day they begin, a new
   one added (a price already used is never changed), and the exchange rate. */
const PROVIDERS: [string, string][] = [['gemini', 'Google Gemini'], ['openai', 'OpenAI'], ['groq', 'Groq'], ['anthropic', 'Claude']];
const EMPTY = { provider: 'gemini', model: '', effectiveFrom: '', inputUsd: null as number | null, cachedUsd: null as number | null, audioUsd: null as number | null, outputUsd: null as number | null, source: '' };

export default function PricesCard({ data }: { data: Analytics }) {
  const { t } = useTranslation();
  const toast = useToast();
  const refresh = useRefreshAnalytics();
  const f = useFormat(data.settings.usd_to_sar);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.prices.${key}`, o);
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [rate, setRate] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const current = priceOn(data.prices, data.settings.active_provider, data.settings.active_model, data.today);
  const price = (v: number | null) => (v === null || v === undefined ? k('none') : f.num(Number(v), Number(v) < 0.1 ? 3 : 2));

  const run = async (job: () => Promise<unknown>, done: string, after: () => void) => {
    setBusy(true);
    try {
      await job();
      toast.success(done);
      after();
      await refresh();
    } catch (err: any) {
      toast.error(err?.code === 'price_exists' ? k('exists') : getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    if (!form || !form.model.trim() || !form.effectiveFrom || form.inputUsd === null || form.outputUsd === null) { toast.error(k('bad')); return; }
    void run(() => addPrice({ ...form, model: form.model.trim(), inputUsd: form.inputUsd!, outputUsd: form.outputUsd!, source: form.source.trim() || undefined }),
      k('saved'), () => setForm(null));
  };
  const num = (key: 'inputUsd' | 'cachedUsd' | 'audioUsd' | 'outputUsd', label: string) => (
    <label className="grid gap-1 text-sm font-bold text-content-muted">
      {label}
      <NumberField kind="quantity" decimals={4} min={0} value={form![key]} onValueChange={(v) => setForm((p) => p && { ...p, [key]: v })} className={inputClass} dir="ltr" />
    </label>
  );

  return (
    <Card title={k('title')} action={!form && <button type="button" className={buttonClass} onClick={() => setForm({ ...EMPTY, effectiveFrom: data.today })}><Plus size={16} />{k('add')}</button>}>
      {form && (
        <div className="rounded-xl border border-border p-3.5 space-y-3">
          <div className="grid grid-cols-1 main-640:grid-cols-3 gap-3">
            <div>
              <SmartSelect label={k('provider')} value={form.provider} onChange={(v) => setForm((p) => p && { ...p, provider: v })} options={PROVIDERS.map(([value, label]) => ({ value, label }))} />
            </div>
            <label className="grid gap-1 text-sm font-bold text-content-muted">{k('model')}
              <input className={inputClass} dir="ltr" value={form.model} maxLength={80} onChange={(e) => setForm((p) => p && { ...p, model: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm font-bold text-content-muted">{k('from')}
              <input type="date" className={inputClass} value={form.effectiveFrom} onChange={(e) => setForm((p) => p && { ...p, effectiveFrom: e.target.value })} />
            </label>
          </div>
          <div className="grid grid-cols-2 main-640:grid-cols-4 gap-3">
            {num('inputUsd', k('input'))}{num('cachedUsd', k('cached'))}{num('audioUsd', k('audio'))}{num('outputUsd', k('output'))}
          </div>
          <label className="grid gap-1 text-sm font-bold text-content-muted">{k('source')}
            <input className={inputClass} dir="ltr" value={form.source} maxLength={200} onChange={(e) => setForm((p) => p && { ...p, source: e.target.value })} />
          </label>
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" className={buttonClass} onClick={() => setForm(null)} disabled={busy}>{k('cancel')}</button>
            <button type="button" className={primaryClass} onClick={submit} disabled={busy}>{k('save')}</button>
          </div>
        </div>
      )}
      <ul className="divide-y divide-border/60">
        {data.prices.map((p) => (
          <li key={p.id} className="py-2.5 space-y-1.5">
            <p className="text-sm font-black text-content flex flex-wrap gap-x-2 items-baseline">
              <span dir="ltr">{p.model}</span>
              {current?.id === p.id && <span className="text-sm font-bold text-success">{k('active')}</span>}
              <span className="text-sm font-medium text-content-muted">{k('from')} {f.day(p.effective_from)}</span>
            </p>
            <dl className="grid grid-cols-2 main-640:grid-cols-4 gap-x-4 gap-y-1 text-sm">
              {([['input', p.input_usd], ['cached', p.cached_usd], ['audio', p.audio_usd], ['output', p.output_usd]] as const).map(([key, v]) => (
                <div key={key} className="flex justify-between gap-2"><dt className="text-content-muted">{k(key)}</dt><dd className="tabular-nums font-bold" dir="ltr">{price(v)}</dd></div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-sm text-content-muted font-medium">
        {rate === null ? (
          <>
            <span>{k('rate', { v: f.num(data.settings.usd_to_sar, 2) })}</span>
            <button type="button" className="font-black text-brand hover:underline" onClick={() => setRate(data.settings.usd_to_sar)}>{k('rate_edit')}</button>
          </>
        ) : (
          <>
            <label className="flex items-center gap-2">
              <NumberField kind="quantity" decimals={4} min={0.01} max={99} value={rate} onValueChange={setRate} className={`${inputClass} w-28`} dir="ltr" aria-label={k('rate_label')} />
              {k('rate_label')}
            </label>
            <button type="button" className={primaryClass} disabled={busy || !rate} onClick={() => void run(() => saveRate(rate!), k('rate_saved'), () => setRate(null))}>{k('rate_save')}</button>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => setRate(null)}>{k('cancel')}</button>
          </>
        )}
      </div>
      <p className="text-sm text-content-muted font-medium">{k('past_note')}</p>
    </Card>
  );
}
