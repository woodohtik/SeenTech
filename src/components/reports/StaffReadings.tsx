/**
 * «حسب الموظف» (seen-reports-by-role-study.md, phase 6a, ف8): each
 * cashier's closings (how many, the differences' sum, how many over 10
 * riyals) and each employee's discounts (manual, offers, the manual one's
 * share of their sales before it), for the reports' period and branch --
 * public.report_attention. Not there for whoever may not see the money.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { PriceDisplay } from '../PriceDisplay';
import { usePeriodAttention, type RawAttention } from '../home/attentionReadings';
import { periodOf } from './usePeriodReadings';

const TH = 'px-3 py-2 text-start text-sm font-black text-content-muted';
const TD = 'px-3 py-2 text-sm font-bold text-content tabular-nums';

export function StaffReadings({ dateRange }: { dateRange: { start: string; end: string } }) {
  const { t } = useTranslation();
  const { from, to } = periodOf(dateRange.start, dateRange.end);
  const q = usePeriodAttention(from, to);
  if (q.isError) {
    if ((q.error as { code?: string } | null)?.code === '42501') return null;
    return <p className="text-sm font-bold text-danger" role="alert">{t('reports.by_staff.load_failed')}</p>;
  }
  const r = q.data as RawAttention | undefined;
  if (!r) return null;
  const name = (n: string | null) => n ?? t('reports.by_staff.unknown');
  return (
    <section aria-labelledby="by-staff-title" className="space-y-4">
      <h2 id="by-staff-title" className="text-lg font-black text-content">{t('reports.by_staff.title')}</h2>
      <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface overflow-x-auto">
          <h3 className="font-black text-content mb-2">{t('reports.by_staff.cash_title', { limit: r.cash.limit })}</h3>
          {r.cash.by_cashier.length === 0 ? <p className="text-sm text-content-muted">{t('reports.by_staff.no_closings')}</p> : (
            <table data-testid="by-cashier" className="w-full">
              <thead><tr><th className={TH}>{t('reports.by_staff.cashier')}</th><th className={TH}>{t('reports.by_staff.closings')}</th><th className={TH}>{t('reports.by_staff.difference')}</th><th className={TH}>{t('reports.by_staff.flagged')}</th></tr></thead>
              <tbody>
                {r.cash.by_cashier.map((c) => (
                  <tr key={c.staff_id} data-flagged={c.flagged > 0 || undefined} className={c.flagged > 0 ? 'bg-danger/5' : undefined}>
                    <td className={TD}>{c.staff_name}</td><td className={TD}>{c.shifts}</td>
                    <td className={TD}><PriceDisplay amount={Number(c.total)} /></td>
                    <td className={`${TD} ${c.flagged > 0 ? 'text-danger' : ''}`}>{c.flagged}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="p-4 rounded-2xl border border-border bg-surface overflow-x-auto">
          <h3 className="font-black text-content mb-2">{t('reports.by_staff.discounts_title')}</h3>
          {r.discounts.by_staff.length === 0 ? <p className="text-sm text-content-muted">{t('reports.by_staff.no_discounts')}</p> : (
            <table data-testid="discounts-by-staff" className="w-full">
              <thead><tr><th className={TH}>{t('reports.by_staff.employee')}</th><th className={TH}>{t('reports.by_staff.orders')}</th><th className={TH}>{t('reports.by_staff.manual')}</th><th className={TH}>{t('reports.by_staff.offers')}</th><th className={TH}>{t('reports.by_staff.share')}</th></tr></thead>
              <tbody>
                {r.discounts.by_staff.map((d) => (
                  <tr key={d.staff_id ?? 'none'}>
                    <td className={TD}>{name(d.staff_name)}</td><td className={TD}>{d.orders}</td>
                    <td className={TD}><PriceDisplay amount={Number(d.manual)} /></td>
                    <td className={TD}><PriceDisplay amount={Number(d.offers)} /></td>
                    <td className={TD}>{d.pct === null ? '—' : `${Number(d.pct)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
