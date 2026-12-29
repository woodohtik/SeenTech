import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, HeartPulse, Users } from 'lucide-react';
import { Icon } from '../../../ui/Icon';
import { StatCard, StatBadge } from '../../../ui/StatCard';
import { PriceDisplay } from '../../../PriceDisplay';
import { localeOf } from '../../../../lib/direction';
import { STATUS_CONFIG } from '../../../orderStatusConfig';
import { compareWindows, healthScore, type TenantPageData } from '../tenantPageData';

const USAGE = ['orders', 'invoices', 'whatsapp', 'assistant', 'stock_moves'] as const;

/**
 * «التحليلات»: what TenantAnalyticsDashboard showed (health, money, the team at work), from the
 * page's one read, plus the orders by status and the use of the features.
 */
export default function AnalyticsTab({ page }: { page: TenantPageData }) {
  const { t, i18n } = useTranslation();
  const w = compareWindows(page.series);
  const health = healthScore(page);
  const maxStatus = Math.max(1, ...page.orders_by_status.map((s) => s.count));
  const time = (iso: string) => new Date(iso).toLocaleTimeString(localeOf(i18n.language), { timeStyle: 'short' });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 main-900:grid-cols-4 gap-3">
        <StatCard label={t('saas.tenant_page.analytics.health')} value={`${health.score}/100`} icon={<HeartPulse size={20} aria-hidden />}
          badge={<StatBadge tone={health.risk === 'low' ? 'success' : health.risk === 'high' ? 'danger' : 'info'}>{t(`saas.tenant_page.analytics.risk.${health.risk}`)}</StatBadge>} />
        <StatCard label={t('saas.tenant_page.analytics.avg_order')} value={<PriceDisplay amount={w.avgOrder} />} />
        <StatCard label={t('saas.tenant_page.analytics.daily_avg')} value={<PriceDisplay amount={w.sales / 30} />} />
        <StatCard label={t('saas.tenant_page.analytics.shift_hours')} icon={<Clock size={20} aria-hidden />}
          value={page.presence.shift_hours_30d === null ? '—' : t('saas.tenant_page.analytics.hours', { count: Number(page.presence.shift_hours_30d) })} />
      </div>

      <div className="grid gap-4 main-1024:grid-cols-2">
        <section className="bg-surface rounded-2xl border border-border p-5" data-orders-by-status>
          <h2 className="text-base font-black text-content flex items-center gap-2"><Icon name="chart-line" size={18} />{t('saas.tenant_page.analytics.by_status')}</h2>
          {page.orders_by_status.length === 0 ? (
            <p className="py-6 text-center text-sm font-bold text-content-muted">{t('saas.tenant_page.analytics.no_orders')}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {page.orders_by_status.map((s) => (
                <li key={s.status} className="text-sm font-bold">
                  <div className="flex justify-between"><span>{STATUS_CONFIG[s.status as keyof typeof STATUS_CONFIG] ? t(STATUS_CONFIG[s.status as keyof typeof STATUS_CONFIG].labelKey) : s.status}</span><span>{s.count}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-surface-muted overflow-hidden">
                    <div className="h-full bg-brand rounded-full" style={{ width: `${(s.count / maxStatus) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-surface rounded-2xl border border-border p-5" data-usage>
          <h2 className="text-base font-black text-content">{t('saas.tenant_page.analytics.usage')}</h2>
          <dl className="mt-3 divide-y divide-border">
            {USAGE.map((k) => (
              <div key={k} className="py-2 flex justify-between gap-3 text-sm">
                <dt className="font-bold text-content-muted">{t(`saas.tenant_page.analytics.usage_items.${k}`)}</dt>
                <dd className="font-black text-content text-end">
                  {page.usage[k] === null ? <span className="text-content-muted text-sm">{t('saas.tenant_page.analytics.not_recorded')}</span> : page.usage[k]}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="bg-surface rounded-2xl border border-border p-5">
        <h2 className="text-base font-black text-content flex items-center gap-2"><Users size={18} aria-hidden />{t('saas.tenant_page.analytics.working_now')}</h2>
        {page.presence.active_now.length === 0 ? (
          <p className="py-4 text-sm font-bold text-content-muted">{t('saas.tenant_page.analytics.nobody_now')}</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {page.presence.active_now.map((p) => (
              <li key={`${p.name}-${p.last_seen}`} className="px-3 py-1.5 rounded-full bg-[var(--seen-success-bg)] text-sm font-bold text-content">
                {p.name} · <time dateTime={p.last_seen}>{time(p.last_seen)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
