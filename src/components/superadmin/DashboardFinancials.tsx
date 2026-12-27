import React from 'react';
import { useTranslation } from 'react-i18next';
import { MousePointer2, TrendingUp } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { StatCard } from '../ui/StatCard';
import { PriceDisplay } from '../PriceDisplay';
import { LTV_MONTHS, estimatedLtv, monthlyEquivalent, type RevenueReport } from '../../lib/saasRevenue';
import type { AdminPlan } from './adminData';
import type { ShopRow } from './shopRows';

/**
 * «المالية» (seen-superadmin-audit-2026-12-10-task.md, phase 1 items 1-4):
 * ARPU and ARR from the report; the lifetime value is an estimate on the
 * report's ARPU, and says so. Each plan: its price for its own period, its
 * monthly share, and the shops on it that paid for today.
 */
export function planPriceText(plan: Pick<AdminPlan, 'price' | 'billingPeriod'>, t: (k: string, o?: Record<string, unknown>) => string): string {
  if (!(plan.price > 0)) return t('saas.console.price_free');
  return plan.billingPeriod === 'year'
    ? t('saas.console.price_year', { price: plan.price, monthly: monthlyEquivalent(plan.price, 'year') })
    : t('saas.console.price_month', { price: plan.price });
}

export default function DashboardFinancials({ report, plans, rows }: { report: RevenueReport; plans: AdminPlan[]; rows: ShopRow[] }) {
  const { t } = useTranslation();
  const paying = rows.filter((r) => !r.isTest && r.info.state === 'paid' && !r.unpaid);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 main-720:grid-cols-3 gap-4">
        <StatCard label={t('saas.console.kpi.arpu')} value={<PriceDisplay amount={report.arpu} />} icon={<MousePointer2 size={20} className="text-info" />} footer={t('saas.console.kpi.arpu_note')} />
        <StatCard label={t('saas.console.kpi.arr')} value={<PriceDisplay amount={report.arr} />} icon={<TrendingUp size={20} className="text-success" />} footer={t('saas.console.kpi.arr_note')} />
        <StatCard label={t('saas.console.kpi.ltv')} value={<PriceDisplay amount={estimatedLtv(report.arpu)} />} icon={<Icon name="chart-line" size={20} className="text-brand" />}
          footer={t('saas.console.kpi.ltv_note', { months: LTV_MONTHS })} />
      </div>

      <section className="bg-surface p-5 main-640:p-6 rounded-2xl border border-border">
        <h3 className="text-lg font-black text-content">{t('saas.plans_performance_title')}</h3>
        <p className="text-content-muted font-bold text-sm mt-1">{t('saas.console.plans_performance_note')}</p>
        <div className="grid grid-cols-1 main-720:grid-cols-2 main-1024:grid-cols-3 gap-4 mt-4">
          {plans.map((plan) => {
            const onPlan = paying.filter((r) => r.tenant.planId === plan.id).length;
            return (
              <div key={plan.id} data-plan-card={plan.id} className="p-5 bg-surface-muted rounded-2xl border border-border flex flex-col justify-between gap-4">
                <div>
                  <h4 className="text-base font-black text-content">{plan.name}</h4>
                  <p className="text-sm text-content-muted font-bold mt-1">{planPriceText(plan, t)}</p>
                </div>
                <div className="border-t border-border pt-3 flex items-end justify-between gap-3">
                  <div>
                    <span className="text-sm font-bold text-content-muted">{t('saas.console.paying_on_plan')}</span>
                    <div className="text-base font-black text-content">{onPlan}</div>
                  </div>
                  <div className="text-end">
                    <span className="text-sm font-bold text-content-muted">{t('saas.console.monthly_share')}</span>
                    <div className="text-base font-black text-success"><PriceDisplay amount={onPlan * monthlyEquivalent(plan.price, plan.billingPeriod)} /></div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
