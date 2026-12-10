import React from 'react';
import type { TFunction } from 'i18next';
import { Repeat, UserCheck, Users } from 'lucide-react';
import { StatCard } from '../ui/StatCard';
import { AutoGrid } from '../ui/AutoGrid';

/**
 * The shop's customers in figures (seen-role-readings-gaps-task.md, Q2): moved
 * here from the owner's «الرئيسية» -- every customer, those with an order in
 * the period, and how many of those came back (the dashboard's retention:
 * customers with more than one order over customers with one or more).
 */
export function CustomerTotals({ t, total, active, retentionRate }: { t: TFunction; total: number; active: number; retentionRate: number }) {
  return (
    <AutoGrid min={200} maxColumns={3} data-testid="report-customer-totals">
      <StatCard id="report-customers-total" label={t('dashboard.total_customers')} value={total.toLocaleString()} icon={<Users size={20} aria-hidden="true" />} />
      <StatCard id="report-customers-active" label={t('dashboard.active_customers')} value={active.toLocaleString()} icon={<UserCheck size={20} aria-hidden="true" />} />
      <StatCard id="report-customers-retention" label={t('dashboard.customer_retention')} value={`${retentionRate.toFixed(1)}%`} icon={<Repeat size={20} aria-hidden="true" />} />
    </AutoGrid>
  );
}
