import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { NumberField } from '../../ui/NumberField';
import { useToast } from '../../../contexts/ToastContext';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { saveTenantFields } from '../tenant/tenantPageData';
import { shopTable } from './analyticsMath';
import { useRefreshAnalytics, type TabProps } from './analyticsData';
import { Card, useFormat, inputClass, buttonClass, primaryClass } from './ui';

/* seen-assistant-admin-task.md, phase 2 item 8: each shop -- Salem on or off, its owner's consent, its numbers,
   and its own daily limit (empty = the platform's, founder question 9). The name opens the shop's page. Changes
   wait for «حفظ», and are saved through the platform's edit of a shop, which logs each one before and after. */
type Edit = { assistant_enabled?: boolean; assistant_daily_limit?: number | null };

export default function ShopsTab({ data, tenant }: TabProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const refresh = useRefreshAnalytics();
  const f = useFormat(data.settings.usd_to_sar);
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.shops.${key}`, o);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const table = useMemo(() => shopTable(data.shops.filter((s) => !tenant || s.id === tenant), data.rows, data.messages)
    .sort((a, b) => b.cost - a.cost || b.messages - a.messages || a.name.localeCompare(b.name)), [data, tenant]);
  const shown = table.filter((s) => !search.trim() || s.name.toLowerCase().includes(search.trim().toLowerCase()));
  const platform = Number(data.settings.daily_message_limit) || 0;
  const changed = Object.keys(edits).length > 0;
  const edit = (id: string, patch: Edit) => setEdits((p) => ({ ...p, [id]: { ...p[id], ...patch } }));

  const save = async () => {
    setBusy(true);
    const failedNames: string[] = [];
    for (const [id, patch] of Object.entries(edits)) {
      try {
        await saveTenantFields(id, patch);
      } catch (err) {
        failedNames.push(`${table.find((s) => s.id === id)?.name ?? id} (${getFriendlyErrorMessage(err)})`);
      }
    }
    setBusy(false);
    if (failedNames.length) toast.error(k('save_failed', { name: failedNames.join('، ') }));
    else toast.success(k('saved'));
    setEdits({});
    await refresh();
  };

  return (
    <div className="space-y-4">
      <Card title={k('title')}>
        <p className="text-sm text-content-muted font-medium">{platform > 0 ? k('hint', { n: f.num(platform) }) : k('hint_unlimited')}</p>
        {!tenant && <input type="search" className={inputClass} placeholder={k('search')} aria-label={k('search')} value={search} onChange={(e) => setSearch(e.target.value)} />}
        <div className="hidden main-1024:grid grid-cols-[minmax(0,2fr)_4rem_6rem_repeat(4,minmax(0,1fr))_7rem] gap-3 px-1 text-sm font-bold text-content-muted">
          <span>{k('shop')}</span><span>{k('salem')}</span><span>{k('consent')}</span><span className="text-end">{k('messages')}</span>
          <span className="text-end">{k('voice')}</span><span className="text-end">{k('cost')}</span><span className="text-end">{k('per_message')}</span><span>{k('limit')}</span>
        </div>
        {!shown.length && <p className="text-sm text-content-muted font-medium">{k('empty')}</p>}
        <ul className="divide-y divide-border/60">
          {shown.map((s) => {
            const e = edits[s.id] ?? {};
            const on = e.assistant_enabled ?? s.assistant_enabled;
            const limit = 'assistant_daily_limit' in e ? e.assistant_daily_limit : s.daily_limit;
            const cell = (label: string, value: ReactNode) => (
              <div className="flex justify-between gap-2 main-1024:block main-1024:text-end">
                <span className="text-sm text-content-muted main-1024:hidden">{label}</span><span className="text-sm font-bold tabular-nums">{value}</span>
              </div>
            );
            return (
              <li key={s.id} className="py-3 grid grid-cols-2 main-1024:grid-cols-[minmax(0,2fr)_4rem_6rem_repeat(4,minmax(0,1fr))_7rem] gap-x-3 gap-y-2 items-center">
                <div className="col-span-2 main-1024:col-span-1 min-w-0 flex items-center gap-2">
                  <Link to={`/admin/tailors/${s.id}`} className="font-black text-content hover:text-brand hover:underline truncate">{s.name}</Link>
                  {s.is_test && <span className="text-sm font-bold text-content-muted shrink-0">{k('test')}</span>}
                </div>
                <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                  <input type="checkbox" role="switch" checked={on} aria-label={k('salem_aria', { name: s.name })}
                    onChange={(ev) => edit(s.id, { assistant_enabled: ev.target.checked })} className="size-5 accent-[var(--brand)]" />
                  <span className="text-sm text-content-muted main-1024:hidden">{k('salem')}</span>
                </label>
                <span className={s.opted_in ? 'text-sm font-bold text-success' : 'text-sm font-bold text-content-muted'}>{s.opted_in ? k('consent_yes') : k('consent_no')}</span>
                {cell(k('messages'), f.num(s.messages))}
                {cell(k('voice'), f.num(s.voice))}
                {cell(k('cost'), f.sar(s.cost))}
                {cell(k('per_message'), s.perMessage === null ? '—' : f.halala(s.perMessage))}
                <label className="col-span-2 main-1024:col-span-1 flex items-center justify-between gap-2">
                  <span className="text-sm text-content-muted main-1024:hidden">{k('limit')}</span>
                  <NumberField kind="integer" keepZero min={0} max={100000} value={limit ?? null} placeholder={platform > 0 ? String(platform) : '—'}
                    aria-label={k('limit_aria', { name: s.name })} onValueChange={(v) => edit(s.id, { assistant_daily_limit: v })} className={`${inputClass} w-28`} dir="ltr" />
                </label>
              </li>
            );
          })}
        </ul>
      </Card>
      {changed && (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-lg" role="status">
          <span className="text-sm font-bold text-content-muted">{k('unsaved')}</span>
          <button type="button" className={buttonClass} onClick={() => setEdits({})} disabled={busy}>{k('undo')}</button>
          <button type="button" className={primaryClass} onClick={() => void save()} disabled={busy}>{k('save')}</button>
        </div>
      )}
    </div>
  );
}
