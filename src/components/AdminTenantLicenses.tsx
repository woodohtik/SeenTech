import React, { useEffect, useMemo, useState } from 'react';
import { Clock, CreditCard } from 'lucide-react';
import { Icon } from './ui/Icon';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { cn } from '../lib/utils';
import { ResponsiveTable } from './ui/ResponsiveTable';
import { getPlanName } from '../utils/tenantSubscription';
import ShopsDueDeletionSummary from './admin/ShopsDueDeletionSummary';
import ActivatePlanModal from './superadmin/ActivatePlanModal';
import ExtendTrialModal from './superadmin/ExtendTrialModal';
import { ADMIN_KEYS, useAdminPlans, useAdminTenants, useRefreshAdminData, useRevenueReport } from './superadmin/adminData';
import { buildShopRows, filterShopRows, type ShopFilter, type ShopRow } from './superadmin/shopRows';
import { ShopFilterBar, ShopFlags } from './superadmin/ShopListParts';
import { SubscriptionStateBadge, daysLeftText } from './superadmin/SubscriptionStateBadge';
import type { Tenant } from '../types';

/**
 * «التراخيص» (/admin/licenses): each shop's plan and subscription, as the
 * server holds them (seen-superadmin-audit-2026-12-10-task.md, phases 1-3).
 * Activating, renewing or changing a plan is one window (admin_activate_plan,
 * with an amount and a reason); extending is for a trial only
 * (admin_extend_trial, with days and a reason). Plans come from the plans
 * table -- no plan or price is written here.
 */
export default function AdminTenantLicenses() {
  const { t } = useTranslation();
  const { dbUser } = useAuth();
  const { success: showSuccess } = useToast();
  const qc = useQueryClient();
  const refresh = useRefreshAdminData();

  const { data: tenants = [], isLoading } = useAdminTenants();
  const { data: plans = [] } = useAdminPlans();
  const { data: report } = useRevenueReport();

  const [filter, setFilter] = useState<ShopFilter>({ search: '', hideTest: true, unpaidOnly: false });
  const [activating, setActivating] = useState<Tenant | null>(null);
  const [extending, setExtending] = useState<Tenant | null>(null);
  const canAct = dbUser?.role === 'super_admin';

  useEffect(() => {
    const channel = supabase
      .channel('tenants_changes_licenses')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tenants' }, () => void qc.invalidateQueries({ queryKey: ADMIN_KEYS.tenants }))
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc]);

  const unpaidIds = useMemo(() => report?.unpaidPaidPlan ?? [], [report]);
  const rows = useMemo(() => buildShopRows(tenants, unpaidIds), [tenants, unpaidIds]);
  const shown = filterShopRows(rows, filter);
  const unpaidCount = rows.filter((r) => r.unpaid && !(filter.hideTest && r.isTest)).length;

  const planName = (row: ShopRow) => getPlanName(plans, row.tenant.planId, t('saas.tenants.custom_plan'));

  const actions = (row: ShopRow) => canAct && (
    <div className="flex flex-wrap gap-2 justify-end">
      <button type="button" onClick={() => setActivating(row.tenant)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-black text-white hover:bg-brand/90">
        <CreditCard size={16} />
        {t('saas.console.activate.open')}
      </button>
      {row.info.isTrial && (
        <button type="button" onClick={() => setExtending(row.tenant)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-border bg-surface px-4 text-sm font-black text-content hover:bg-surface-muted">
          <Clock size={16} />
          {t('saas.console.extend.open')}
        </button>
      )}
    </div>
  );

  const remaining = (row: ShopRow) => (
    <span className={cn('text-sm font-black whitespace-nowrap', (row.info.daysLeft ?? 99) < 0 ? 'text-danger' : (row.info.daysLeft ?? 99) <= 3 ? 'text-warning' : 'text-content')}>
      {daysLeftText(row.info, t)}
    </span>
  );

  const name = (row: ShopRow) => (
    <div className="min-w-[12rem]">
      <div className="font-black text-sm text-content">{row.tenant.name}</div>
      <bdi dir="ltr" className="block text-sm font-bold text-content-muted">{row.tenant.ownerEmail}</bdi>
      <ShopFlags row={row} />
    </div>
  );

  const planBadge = (row: ShopRow) => (
    <span className="inline-block whitespace-nowrap rounded-full border border-brand/10 bg-brand/5 px-3 py-1 text-sm font-black text-brand">{planName(row)}</span>
  );

  const done = async (message: string) => {
    setActivating(null);
    setExtending(null);
    showSuccess(message);
    await refresh();
  };

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-3xl font-black text-content flex items-center gap-3">
          <Icon name="file-invoice" className="text-brand" size={32} />
          {t('saas.tenants.licenses_title')}
        </h2>
        <p className="text-content-muted font-bold text-sm mt-1">{t('saas.tenants.licenses_subtitle')}</p>
      </header>

      <ShopsDueDeletionSummary />

      <section className="bg-surface rounded-2xl border border-border shadow-sm" data-licenses>
        <div className="p-5 border-b border-border">
          <ShopFilterBar filter={filter} onChange={setFilter} unpaidCount={unpaidCount} />
        </div>
        {isLoading ? (
          <div className="py-12 text-center text-content-muted font-bold">{t('saas.console.loading')}</div>
        ) : shown.length === 0 ? (
          <div className="py-12 text-center text-content-muted font-bold">{t('saas.console.no_shops')}</div>
        ) : (
          <ResponsiveTable
            label={t('saas.tenants.licenses_title')}
            table={
              <table className="w-full text-start">
                <thead>
                  <tr className="bg-surface-muted/30 border-b border-border text-sm font-black text-content-muted">
                    <th className="px-5 py-4 text-start">{t('saas.tenants.col_subscriber')}</th>
                    <th className="px-5 py-4 text-start">{t('saas.tenants.col_current_plan')}</th>
                    <th className="px-5 py-4 text-start">{t('common.status')}</th>
                    <th className="px-5 py-4 text-start">{t('saas.tenants.col_remaining_period')}</th>
                    <th className="px-5 py-4 text-end">{t('shift_history.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {shown.map((row) => (
                    <tr key={row.tenant.id} data-shop-row={row.tenant.id} className="hover:bg-surface-muted/20">
                      <td className="px-5 py-4 whitespace-normal">{name(row)}</td>
                      <td className="px-5 py-4">{planBadge(row)}</td>
                      <td className="px-5 py-4"><SubscriptionStateBadge info={row.info} /></td>
                      <td className="px-5 py-4">{remaining(row)}</td>
                      <td className="px-5 py-4">{actions(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
            cards={
              <ul className="divide-y divide-border">
                {shown.map((row) => (
                  <li key={row.tenant.id} data-shop-card={row.tenant.id} className="p-4 space-y-3">
                    {name(row)}
                    <div className="flex flex-wrap items-center gap-2">
                      {planBadge(row)}
                      <SubscriptionStateBadge info={row.info} />
                      {remaining(row)}
                    </div>
                    {actions(row)}
                  </li>
                ))}
              </ul>
            }
          />
        )}
      </section>

      {activating && (
        <ActivatePlanModal isOpen tenant={activating} plans={plans} onClose={() => setActivating(null)}
          onDone={() => void done(t('saas.tenants.plan_updated'))} />
      )}
      {extending && (
        <ExtendTrialModal isOpen tenant={extending} onClose={() => setExtending(null)}
          onDone={() => void done(t('saas.tenants.trial_extended'))} />
      )}
    </div>
  );
}
