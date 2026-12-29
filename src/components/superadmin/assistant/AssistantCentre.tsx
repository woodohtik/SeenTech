import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { isRtlLang } from '../../../lib/direction';
import { cn } from '../../../lib/utils';
import { useToast } from '../../../contexts/ToastContext';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { SmartSelect } from '../../ui/SmartSelect';
import { periodRange, type PeriodKey } from './analyticsMath';
import { useAssistantAnalytics, riyadhToday, type TabProps } from './analyticsData';
import { buttonClass, primaryClass } from './ui';
import OverviewTab from './OverviewTab';
import CostTab from './CostTab';
import VoiceTab from './VoiceTab';
import QualityTab from './QualityTab';
import ShopsTab from './ShopsTab';
import SettingsTab from './SettingsTab';
import UnansweredTab from './UnansweredTab';
import { useUnanswered } from './unansweredData';

/* seen-assistant-admin-task.md, phase 2: /admin/assistant-settings is the assistant centre -- tabs for its cost,
   voice, quality, shops and settings, one file each. The tab is in the link (?tab=cost), like the shop's page.
   Phase 4: «ما رد عليها» after the quality; like the settings, it has no period and reads its own list. */
export const CENTRE_TABS = ['overview', 'cost', 'voice', 'quality', 'unanswered', 'shops', 'settings'] as const;
export type CentreTab = (typeof CENTRE_TABS)[number];
export const centreTabFrom = (v: string | null): CentreTab => ((CENTRE_TABS as readonly string[]).includes(v ?? '') ? (v as CentreTab) : 'overview');
const PERIODS: PeriodKey[] = ['month', '7d', 'today', 'last_month'];
const OWN: Partial<Record<CentreTab, React.ComponentType>> = { settings: SettingsTab, unanswered: UnansweredTab };
const PANELS: Record<Exclude<CentreTab, 'settings' | 'unanswered'>, React.ComponentType<TabProps>> = {
  overview: OverviewTab, cost: CostTab, voice: VoiceTab, quality: QualityTab, shops: ShopsTab,
};

export default function AssistantCentre() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const rtl = isRtlLang(i18n.language);
  const [params, setParams] = useSearchParams();
  const tab = centreTabFrom(params.get('tab'));
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [tenant, setTenant] = useState('');
  const { from, to } = periodRange(period, riyadhToday());
  const own = OWN[tab];
  const q = useAssistantAnalytics(from, to, tenant || null, !own);
  const newCount = useUnanswered().data?.new_count ?? 0; // the tab's count: the topics still «new» (item 11)
  const k = (key: string) => t(`saas.assistant_centre.${key}`);

  const setTab = (next: CentreTab) => {
    const p = new URLSearchParams(params);
    if (next === 'overview') p.delete('tab');
    else p.set('tab', next);
    setParams(p, { replace: true });
  };
  // Arrows move between the tabs (in Arabic, left is the next one), Home and End to the ends.
  const onKey = (e: React.KeyboardEvent) => {
    const i = CENTRE_TABS.indexOf(tab);
    const step = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }[e.key as 'ArrowLeft' | 'ArrowRight'];
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? CENTRE_TABS.length - 1 : step !== undefined ? (i + step + CENTRE_TABS.length) % CENTRE_TABS.length : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(CENTRE_TABS[to]);
    document.getElementById(`assistant-tab-${CENTRE_TABS[to]}`)?.focus();
  };
  const exportXlsx = async () => {
    if (!q.data) return;
    if (!q.data.rows.length) { toast.error(k('excel.empty')); return; }
    try {
      const { exportUsageXlsx } = await import('./exportUsage');
      await exportUsageXlsx(q.data.rows, t, q.data.settings.usd_to_sar, from, to);
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err));
    }
  };

  const Panel = PANELS[tab as keyof typeof PANELS];
  return (
    <div className="space-y-4 font-sans" dir={rtl ? 'rtl' : 'ltr'} data-assistant-centre>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl main-640:text-3xl font-black text-content">{k('title')}</h2>
          <p className="text-content-muted font-bold mt-1">{k('subtitle')}</p>
        </div>
        {!own && (
          <button type="button" className={buttonClass} onClick={() => void exportXlsx()} disabled={!q.data}><Download size={16} />{k('export')}</button>
        )}
      </div>
      <div role="tablist" data-scroll-chips aria-label={k('tabs.label')} onKeyDown={onKey} className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {CENTRE_TABS.map((key) => (
          <button key={key} id={`assistant-tab-${key}`} type="button" role="tab" aria-selected={tab === key} aria-controls="assistant-panel"
            tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}
            className={cn('h-10 px-4 rounded-full text-sm font-black whitespace-nowrap border transition-colors',
              tab === key ? 'bg-brand text-white border-brand' : 'bg-surface text-content border-border hover:bg-surface-muted')}>
            {k(`tabs.${key}`)}
            {key === 'unanswered' && newCount > 0 && <span className="ms-2 rounded-full bg-danger text-white px-2 text-sm">{newCount}</span>}
          </button>
        ))}
      </div>
      {!own && (
        <div className="grid grid-cols-1 main-640:grid-cols-[14rem_18rem] gap-2">
          <SmartSelect value={period} onChange={(v) => setPeriod(v as PeriodKey)} label={k('period.label')}
            options={PERIODS.map((p) => ({ value: p, label: k(`period.${p}`) }))} />
          <SmartSelect value={tenant} onChange={setTenant} label={k('shop_filter.label')}
            options={[{ value: '', label: k('shop_filter.all') }, ...(q.data?.shops ?? []).map((s) => ({ value: s.id, label: s.name }))]} />
        </div>
      )}
      <div id="assistant-panel" role="tabpanel" aria-labelledby={`assistant-tab-${tab}`} data-assistant-tab={tab}>
        {own ? React.createElement(own)
          : q.isLoading ? <div className="h-64 rounded-2xl bg-surface-muted animate-pulse" aria-hidden />
          : q.isError || !q.data ? (
            <div className="bg-surface rounded-2xl border border-border p-8 text-center space-y-3" role="alert">
              <p className="font-black text-content">{k('load_failed')}</p>
              <button type="button" className={primaryClass} onClick={() => void q.refetch()}>{k('retry')}</button>
            </div>
          ) : <Panel data={q.data} from={from} to={to} tenant={tenant || null} />}
      </div>
    </div>
  );
}
