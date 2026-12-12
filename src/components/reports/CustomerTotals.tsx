import React from 'react';
import type { TFunction } from 'i18next';
import { Repeat, UserCheck, Users } from 'lucide-react';
import { ReadingGrid } from '../readings/ReadingGrid';
import { ReadingKpi } from '../readings/ReadingKpi';
import { ReadingNumber } from '../readings/ReadingNumber';

/**
 * The shop's customers in figures (seen-role-readings-gaps-task.md, Q2): moved
 * here from the owner's «الرئيسية» -- every customer, those with an order in
 * the period, and how many of those came back (the dashboard's retention:
 * customers with more than one order over customers with one or more).
 */
export function CustomerTotals({ t, total, active, retentionRate }: { t: TFunction; total: number; active: number; retentionRate: number }) {
  // Number cards (seen-readings-design-task.md, phase 2).
  return (
    <div data-testid="report-customer-totals">
      <ReadingGrid kind="kpis" className="main-1024:grid-cols-3">
        <ReadingKpi id="report-customers-total" title={t('dashboard.total_customers')} value={<ReadingNumber>{total.toLocaleString()}</ReadingNumber>} icon={<Users aria-hidden="true" />} />
        <ReadingKpi id="report-customers-active" title={t('dashboard.active_customers')} value={<ReadingNumber>{active.toLocaleString()}</ReadingNumber>} icon={<UserCheck aria-hidden="true" />} />
        <ReadingKpi id="report-customers-retention" title={t('dashboard.customer_retention')} value={<ReadingNumber>{`${retentionRate.toFixed(1)}%`}</ReadingNumber>} icon={<Repeat aria-hidden="true" />} />
      </ReadingGrid>
    </div>
  );
}
