import React from 'react';
import { useTranslation } from 'react-i18next';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, Circle } from 'lucide-react';
import { StatCard, StatBadge } from '../../../ui/StatCard';
import { PriceDisplay } from '../../../PriceDisplay';
import { localeOf } from '../../../../lib/direction';
import { cn } from '../../../../lib/utils';
import { compareWindows, READINESS_ITEMS, useTenantTimeline, type TenantPageData } from '../tenantPageData';
import { TimelineList } from '../Timeline';
import SubscriptionCard from './SubscriptionCard';

function Change({ value }: { value: number | null }) {
  const { t } = useTranslation();
  if (value === null) return <StatBadge>{t('saas.tenant_page.no_compare')}</StatBadge>;
  return <StatBadge tone={value >= 0 ? 'success' : 'danger'}><span dir="ltr">{value >= 0 ? '+' : ''}{value}%</span></StatBadge>;
}

/** «نظرة عامة»: five numbers, the daily sales, the subscription, the shop's readiness, the latest four lines. */
export default function OverviewTab({ page, onOpenActivity }: { page: TenantPageData; onOpenActivity: () => void }) {
  const { t, i18n } = useTranslation();
  const w = compareWindows(page.series);
  const ageDays = Math.max(0, Math.floor((Date.now() - new Date(page.tenant.created_at).getTime()) / 86_400_000));
  const chart = page.series.slice(-30).map((d) => ({
    ...d,
    label: new Date(`${d.day}T12:00:00`).toLocaleDateString(localeOf(i18n.language), { day: 'numeric', month: 'short' }),
  }));
  const latest = useTenantTimeline(page.tenant.id, null, 4);
  const done = READINESS_ITEMS.filter((k) => page.readiness[k]).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 main-900:grid-cols-5 gap-3" data-overview-numbers>
        <StatCard label={t('saas.tenant_page.overview.sales_30d')} value={<PriceDisplay amount={w.sales} />} badge={<Change value={w.salesChange} />} />
        <StatCard label={t('saas.tenant_page.overview.orders_30d')} value={String(w.orders)} badge={<Change value={w.ordersChange} />} />
        <StatCard label={t('saas.tenant_page.overview.customers')} value={String(page.counts.customers)}
          footer={t('saas.tenant_page.overview.new_7d', { count: page.counts.customers_new_7d })} />
        <StatCard label={t('saas.tenant_page.overview.staff_active')} value={`${page.counts.staff_active_7d} / ${page.counts.staff}`}
          footer={t('saas.tenant_page.overview.staff_active_note')} />
        <StatCard label={t('saas.tenant_page.overview.age')} value={t('saas.tenants.days_value', { days: ageDays })} />
      </div>

      <div className="grid gap-4 main-1024:grid-cols-3">
        <section className="main-1024:col-span-2 bg-surface rounded-2xl border border-border p-5">
          <h2 className="text-base font-black text-content mb-3">{t('saas.tenant_page.overview.daily_sales')}</h2>
          <div className="h-64" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 14 }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 14 }} width={48} />
                <Tooltip />
                <Area type="monotone" dataKey="sales" name={t('saas.tenant_page.overview.sales')} stroke="var(--brand)" fill="var(--brand)" fillOpacity={0.12} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <SubscriptionCard page={page} />
      </div>

      <div className="grid gap-4 main-1024:grid-cols-2">
        <section className="bg-surface rounded-2xl border border-border p-5" data-readiness>
          <h2 className="text-base font-black text-content flex items-center justify-between">
            {t('saas.tenant_page.readiness.title')}
            <span className="text-sm text-content-muted">{done} / {READINESS_ITEMS.length}</span>
          </h2>
          <ul className="mt-3 space-y-2">
            {READINESS_ITEMS.map((k) => (
              <li key={k} className={cn('flex items-center gap-2 text-sm font-bold', page.readiness[k] ? 'text-content' : 'text-content-muted')}>
                {page.readiness[k] ? <CheckCircle2 size={18} className="text-success" aria-hidden /> : <Circle size={18} aria-hidden />}
                {t(`saas.tenant_page.readiness.${k}`)}
                <span className="sr-only">{page.readiness[k] ? t('saas.tenant_page.readiness.done') : t('saas.tenant_page.readiness.not_yet')}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="bg-surface rounded-2xl border border-border p-5">
          <h2 className="text-base font-black text-content flex items-center justify-between">
            {t('saas.tenant_page.overview.latest')}
            <button type="button" onClick={onOpenActivity} className="text-sm font-bold text-brand hover:underline">{t('saas.tenant_page.overview.all_activity')}</button>
          </h2>
          {latest.isLoading ? <div className="h-32 mt-3 rounded-xl bg-surface-muted animate-pulse" />
            : <TimelineList rows={(latest.data?.pages[0] ?? []).slice(0, 4)} />}
        </section>
      </div>
    </div>
  );
}
