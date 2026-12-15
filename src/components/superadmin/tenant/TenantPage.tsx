import React, { useMemo } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePageTitle } from '../../../lib/pageTitle';
import { isRtlLang } from '../../../lib/direction';
import { localizedVerticalName } from '../../../utils/verticalLabels';
import { cn } from '../../../lib/utils';
import TenantHeader from './TenantHeader';
import { tenantKeys, useRefreshTenant, useTenantPage, useVerticals, type TenantPageData, type TenantRow } from './tenantPageData';
import { useTenantActions } from './useTenantActions';
import OverviewTab from './tabs/OverviewTab';
import AnalyticsTab from './tabs/AnalyticsTab';
import ActivityTab from './tabs/ActivityTab';
import SubscriptionTab from './tabs/SubscriptionTab';
import TeamTab from './tabs/TeamTab';
import SupportTab from './tabs/SupportTab';
import DataTab from './tabs/DataTab';

export const TENANT_TABS = ['overview', 'analytics', 'activity', 'subscription', 'team', 'support', 'data'] as const;
export type TenantTab = (typeof TENANT_TABS)[number];

export function tabFrom(value: string | null): TenantTab {
  return (TENANT_TABS as readonly string[]).includes(value ?? '') ? (value as TenantTab) : 'overview';
}

function Skeleton() {
  return (
    <div className="space-y-4" data-tenant-skeleton aria-busy="true">
      <div className="h-32 rounded-2xl bg-surface-muted animate-pulse" />
      <div className="h-11 rounded-xl bg-surface-muted animate-pulse" />
      <div className="grid grid-cols-2 main-900:grid-cols-5 gap-3">
        {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-24 rounded-2xl bg-surface-muted animate-pulse" />)}
      </div>
      <div className="h-64 rounded-2xl bg-surface-muted animate-pulse" />
    </div>
  );
}

function Loaded({ page, tab, setTab }: { page: TenantPageData; tab: TenantTab; setTab: (t: TenantTab) => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const refresh = useRefreshTenant(page.tenant.id);
  const actions = useTenantActions(page.tenant, () => void refresh());
  const { data: verticalRows = [] } = useVerticals();
  const verticals = useMemo(() => verticalRows.map((v) => ({ key: v.key, name: localizedVerticalName(v, i18n.language) || v.key })), [verticalRows, i18n.language]);
  const verticalName = (key?: string | null) => verticals.find((v) => v.key === (key || 'mens_tailoring'))?.name || key || '';
  usePageTitle(`${page.tenant.name} | ${t('saas.tenants.title')}`);

  // A saved field shows at once; the timeline and the rest are read again behind it.
  const onSaved = (row: TenantRow) => {
    qc.setQueryData<TenantPageData | null>(tenantKeys.page(page.tenant.id), (prev) => (prev ? { ...prev, tenant: { ...prev.tenant, ...row } } : prev));
    void refresh();
  };

  const panel = {
    overview: <OverviewTab page={page} onOpenActivity={() => setTab('activity')} />,
    analytics: <AnalyticsTab page={page} />,
    activity: <ActivityTab tenantId={page.tenant.id} />,
    subscription: <SubscriptionTab page={page} />,
    team: <TeamTab page={page} />,
    support: <SupportTab page={page} actions={actions} />,
    data: <DataTab page={page} actions={actions} verticals={verticals} onSaved={onSaved} />,
  }[tab];

  return (
    <>
      <TenantHeader page={page} actions={actions} verticalName={verticalName} refresh={() => void refresh()} />
      <div role="tablist" data-scroll-chips aria-label={t('saas.tenant_page.tabs.label')} className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {TENANT_TABS.map((k) => (
          <button
            key={k}
            id={`tenant-tab-${k}`}
            type="button"
            role="tab"
            aria-selected={tab === k}
            aria-controls="tenant-panel"
            onClick={() => setTab(k)}
            className={cn('h-10 px-4 rounded-full text-sm font-black whitespace-nowrap border transition-colors',
              tab === k ? 'bg-brand text-white border-brand' : 'bg-surface text-content border-border hover:bg-surface-muted')}
          >
            {t(`saas.tenant_page.tabs.${k}`)}
          </button>
        ))}
      </div>
      <div id="tenant-panel" role="tabpanel" aria-labelledby={`tenant-tab-${tab}`} data-tenant-tab={tab}>
        {panel}
      </div>
    </>
  );
}

/**
 * seen-admin-tenant-page-task.md: one page for a shop, /admin/tailors/:tenantId, in place of the
 * window, the drawer and the analytics page. The tab is in the link (?tab=), so it can be shared.
 */
export default function TenantPage() {
  const { tenantId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const tab = tabFrom(params.get('tab'));
  const q = useTenantPage(tenantId);
  // Back to the list as it was left: its search and filters ride along from the row's link.
  const back = `/admin/tailors${(location.state as { back?: string } | null)?.back ?? ''}`;
  const Chevron = isRtlLang(i18n.language) ? ChevronLeft : ChevronRight;

  const setTab = (next: TenantTab) => {
    const p = new URLSearchParams(params);
    if (next === 'overview') p.delete('tab');
    else p.set('tab', next);
    setParams(p, { replace: true, state: location.state });
  };

  return (
    <div className="space-y-4" data-tenant-page>
      <nav aria-label={t('saas.tenant_page.breadcrumb')} className="text-sm font-bold text-content-muted">
        <ol className="flex items-center gap-1.5 flex-wrap">
          <li><Link to={back} className="hover:text-brand hover:underline">{t('saas.tenants.title')}</Link></li>
          <li aria-hidden><Chevron size={14} /></li>
          <li aria-current="page" className="text-content">{q.data?.tenant.name ?? '…'}</li>
        </ol>
      </nav>
      {q.isLoading ? <Skeleton />
        : q.isError ? (
          <div className="bg-surface rounded-2xl border border-border p-8 text-center space-y-3" role="alert">
            <p className="font-black text-content">{t('saas.tenant_page.load_failed')}</p>
            <button type="button" onClick={() => void q.refetch()} className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-black">{t('saas.tenant_page.retry')}</button>
          </div>
        ) : !q.data ? (
          <div className="bg-surface rounded-2xl border border-border p-8 text-center space-y-3">
            <p className="font-black text-content">{t('saas.tenant_page.not_found')}</p>
            <Link to="/admin/tailors" className="inline-flex h-10 px-5 items-center rounded-xl border border-border text-sm font-bold">{t('saas.tenant_page.back_to_list')}</Link>
          </div>
        ) : <Loaded page={q.data} tab={tab} setTab={setTab} />}
    </div>
  );
}
