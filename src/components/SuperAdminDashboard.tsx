import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { CreditCard, LayoutDashboard, RefreshCw, Server, Shield, Tag } from 'lucide-react';
import { RiyalIcon } from './ui/seenIconComponents';
import { cn } from '../lib/utils';
import { isRtlLang } from '../lib/direction';
import { ADMIN_KEYS, useAdminPlans, useAdminTenants, useRevenueReport } from './superadmin/adminData';
import { buildShopRows } from './superadmin/shopRows';
import DashboardOverview from './superadmin/DashboardOverview';
import DashboardFinancials from './superadmin/DashboardFinancials';
import DashboardActivity from './superadmin/DashboardActivity';
import DashboardSecurity from './superadmin/DashboardSecurity';
import DashboardPlans from './superadmin/DashboardPlans';
import DashboardCoupons from './superadmin/DashboardCoupons';

type TabType = 'overview' | 'financials' | 'performance' | 'security' | 'plans' | 'coupons';

/**
 * The platform dashboard (/admin). seen-superadmin-audit-2026-12-10-task.md:
 * every figure is get_saas_revenue_report's (phase 1), test shops are in no
 * count (phase 2), and nothing is made up -- no CPU or uptime figure, no
 * «مستقر», no support widget (phase 3). Each tab is its own file under
 * superadmin/; the shops, plans and report are read once and shared (phase 4).
 */
export default function SuperAdminDashboard() {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const { data: tenants = [], isLoading: loadingTenants } = useAdminTenants();
  const { data: plans = [] } = useAdminPlans();
  const { data: report, isLoading: loadingReport, isError: reportFailed } = useRevenueReport();

  const rows = useMemo(() => buildShopRows(tenants, report?.unpaidPaidPlan ?? []), [tenants, report]);
  const real = rows.filter((r) => !r.isTest);
  const counts = {
    shops: real.length,
    paid: real.filter((r) => r.info.state === 'paid').length,
    trial: real.filter((r) => r.info.state === 'trial').length,
  };
  const planCounts = plans
    .map((p) => ({ id: p.id, name: p.name, count: real.filter((r) => r.tenant.planId === p.id).length }))
    .filter((p) => p.count > 0);
  const shopName = (id: string) => tenants.find((tn) => tn.id === id)?.name ?? t('saas.console.unknown_shop');

  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });

  const tabs: { id: TabType; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
    { id: 'overview', label: t('saas.overview'), icon: LayoutDashboard },
    { id: 'financials', label: t('saas.financials'), icon: RiyalIcon },
    { id: 'performance', label: t('saas.performance'), icon: Server },
    { id: 'security', label: t('saas.security'), icon: Shield },
    { id: 'plans', label: t('saas.menu_plans'), icon: CreditCard },
    { id: 'coupons', label: t('saas.menu_coupons'), icon: Tag },
  ];

  const loading = loadingTenants || loadingReport;

  return (
    <div className="space-y-6 font-sans" dir={isRtl ? 'rtl' : 'ltr'} data-superadmin-dashboard>
      <div className="flex flex-col main-720:flex-row main-720:items-center justify-between gap-4 pb-5 border-b border-border/60">
        <div>
          <h2 className="text-3xl font-black text-content">{t('saas.console.title')}</h2>
          <p className="text-content-muted font-bold mt-1 text-sm">{t('saas.console.subtitle', { count: counts.shops })}</p>
        </div>
        <button type="button" onClick={() => void refresh()} aria-label={t('saas.refresh_data')}
          className="self-start main-720:self-auto flex items-center gap-2 min-h-11 px-4 bg-surface border border-border text-content hover:bg-surface-muted rounded-xl font-bold text-sm">
          <RefreshCw size={16} />
          <span>{t('saas.refresh_data')}</span>
        </button>
      </div>

      <div role="tablist" aria-label={t('saas.console.title')} className="flex flex-wrap gap-1.5 bg-surface p-1.5 rounded-2xl border border-border/80">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-2 px-4 min-h-11 rounded-xl text-sm font-black whitespace-nowrap',
              activeTab === tab.id ? 'bg-brand text-white' : 'text-content-muted hover:bg-surface-muted hover:text-content',
            )}
          >
            <tab.icon size={15} className="shrink-0" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {(activeTab === 'overview' || activeTab === 'financials') && (
        loading ? (
          <p className="py-16 text-center text-content-muted text-sm font-black">{t('saas.console.loading')}</p>
        ) : reportFailed || !report ? (
          <p role="alert" className="py-16 text-center text-danger text-sm font-black">{t('saas.console.report_failed')}</p>
        ) : activeTab === 'overview' ? (
          <DashboardOverview report={report} counts={counts} planCounts={planCounts} />
        ) : (
          <DashboardFinancials report={report} plans={plans} rows={rows} />
        )
      )}
      {activeTab === 'performance' && <DashboardActivity shopName={shopName} />}
      {activeTab === 'security' && <DashboardSecurity />}
      {activeTab === 'plans' && <DashboardPlans plans={plans} onChanged={() => void qc.invalidateQueries({ queryKey: ADMIN_KEYS.plans })} />}
      {activeTab === 'coupons' && <DashboardCoupons tenants={tenants} plans={plans} />}
    </div>
  );
}
