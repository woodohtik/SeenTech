import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumberField } from '../../ui/NumberField';
import { SmartSelect } from '../../ui/SmartSelect';
import { useToast } from '../../../contexts/ToastContext';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { billCheck } from './analyticsMath';
import { saveBill, useRefreshAnalytics, type Analytics } from './analyticsData';
import { Card, useFormat, inputClass, primaryClass } from './ui';

/* seen-assistant-admin-task.md, phase 2 item 5: the founder types the provider's bill for a month in dollars; it is
   kept, and our own cost of that month is beside it. More than 5% apart is flagged. */
export default function BillCard({ data }: { data: Analytics }) {
  const { t } = useTranslation();
  const toast = useToast();
  const refresh = useRefreshAnalytics();
  const f = useFormat(data.settings.usd_to_sar);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.bill.${key}`, o);
  const provider = data.settings.active_provider;
  const months = data.monthly.filter((m) => m.provider === provider);
  const thisMonth = data.month.start;
  const [month, setMonth] = useState(() => (months.find((m) => m.month < thisMonth) ?? months[0])?.month ?? '');
  const chosen = months.find((m) => m.month === month);
  const [amount, setAmount] = useState<number | null>(chosen?.bill_usd ?? null);
  const [busy, setBusy] = useState(false);
  const check = chosen?.bill_usd != null ? billCheck(Number(chosen.bill_usd), Number(chosen.cost_usd)) : null;
  const monthName = (m: string) => new Date(`${m}T12:00:00Z`).toLocaleDateString(f.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const save = async () => {
    if (!chosen || amount === null) return;
    setBusy(true);
    try {
      await saveBill(chosen.month.slice(0, 7), provider, amount);
      toast.success(k('saved'));
      await refresh();
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={k('title')}>
      <p className="text-sm text-content-muted font-medium">{k('hint')}</p>
      {!months.length ? <p className="text-sm text-content-muted font-medium">{k('none')}</p> : (
        <>
          <div className="grid grid-cols-1 main-640:grid-cols-2 gap-3">
            <div>
              <SmartSelect label={k('month')} value={month} onChange={(v) => { setMonth(v); setAmount(months.find((m) => m.month === v)?.bill_usd ?? null); }}
                options={months.map((m) => ({ value: m.month, label: monthName(m.month) }))} />
            </div>
            <label className="grid gap-1 text-sm font-bold text-content-muted">
              {k('amount')}
              <NumberField kind="money" min={0} value={amount} onValueChange={setAmount} className={inputClass} dir="ltr" />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-muted p-3.5" aria-live="polite">
            <div className="text-sm font-medium text-content">
              <p>{k('ours', { v: f.num(Number(chosen?.cost_usd) || 0, 2) })}</p>
              {check && <p className={check.off ? 'text-danger font-black' : 'text-success font-black'}>
                {check.off ? k('diff_off', { v: f.num(check.diffPct, 1) }) : k('diff_ok', { v: f.num(check.diffPct, 1) })}</p>}
            </div>
            <button type="button" className={primaryClass} onClick={() => void save()} disabled={busy || amount === null}>{k('save')}</button>
          </div>
        </>
      )}
    </Card>
  );
}
