/**
 * «حسب الموظف» (seen-reports-by-role-study.md, phase 6a, ف8): each
 * cashier's closings and each employee's discounts (manual, offers, the
 * manual one's share of their sales before it), for the reports' period and
 * branch -- public.report_attention. Not there for whoever may not see the
 * money. On the readings' parts (seen-readings-design-task.md): a cashier is
 * a row with «عجز X» and «زيادة Y» apart and «N فوق الحد» or «سليم» (Q1) --
 * no total that cancels a shortage with an overage, no red row.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Percent, Scale } from 'lucide-react';
import { PriceDisplay } from '../PriceDisplay';
import { ReadingCard } from '../readings/ReadingCard';
import { ReadingRows } from '../readings/ReadingRows';
import { ReadingTable } from '../readings/ReadingTable';
import { ReadingBadge } from '../readings/ReadingBadge';
import { ReadingEmpty } from '../readings/ReadingEmpty';
import { ReadingGrid } from '../readings/ReadingGrid';
import { ReadingNumber } from '../readings/ReadingNumber';
import { CashSplitBadges } from '../readings/CashDifferenceBadge';
import { dateText } from '../../lib/dateText';
import { usePeriodAttention, type RawAttention } from '../home/attentionReadings';
import { periodOf } from './usePeriodReadings';

/** A discount share above this is red, as «يحتاج انتباهك» counts it. */
const DISCOUNT_FLAG_PCT = 20;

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
  // No start date chosen: the period runs from the shop's first day (periodOf
  // caps it ten years back), so say «من البداية» rather than that cap's date.
  const period = dateRange.start
    ? `${dateText(from)} – ${dateText(to)}`
    : t('reports.by_staff.from_start', { to: dateText(to) });
  return (
    <section aria-labelledby="by-staff-title" className="space-y-4">
      <h2 id="by-staff-title" className="text-lg font-black text-content">{t('reports.by_staff.title')}</h2>
      <ReadingGrid kind="cards">
        <ReadingCard title={t('reports.by_staff.cash_title')} hint={t('reports.by_staff.cash_hint', { period, limit: r.cash.limit })} icon={<Scale aria-hidden="true" />}>
          {r.cash.by_cashier.length === 0 ? <ReadingEmpty>{t('reports.by_staff.no_closings')}</ReadingEmpty> : (
            <ReadingRows testId="by-cashier" rows={r.cash.by_cashier.map((c) => ({
              key: c.staff_id,
              label: c.staff_name,
              meta: t('reports.by_staff.closings_count', { count: Number(c.shifts) }),
              value: <CashSplitBadges short={Number(c.short)} over={Number(c.over)} flagged={Number(c.flagged)} />,
              data: { 'data-flagged': c.flagged > 0 ? 'true' : undefined },
            }))} />
          )}
        </ReadingCard>
        <ReadingCard title={t('reports.by_staff.discounts_title')} icon={<Percent aria-hidden="true" />}>
          {r.discounts.by_staff.length === 0 ? <ReadingEmpty>{t('reports.by_staff.no_discounts')}</ReadingEmpty> : (
            <ReadingTable testId="discounts-by-staff" caption={t('reports.by_staff.discounts_title')}
              columns={[
                { key: 'who', label: t('reports.by_staff.employee') },
                { key: 'orders', label: t('reports.by_staff.orders'), numeric: true },
                { key: 'manual', label: t('reports.by_staff.manual'), numeric: true },
                { key: 'offers', label: t('reports.by_staff.offers'), numeric: true },
                { key: 'share', label: t('reports.by_staff.share'), numeric: true },
              ]}
              rows={r.discounts.by_staff.map((d) => ({
                key: d.staff_id ?? 'none',
                cells: {
                  who: name(d.staff_name),
                  orders: <ReadingNumber>{d.orders}</ReadingNumber>,
                  manual: <PriceDisplay amount={Number(d.manual)} />,
                  offers: <PriceDisplay amount={Number(d.offers)} />,
                  share: d.pct === null ? '—' : <ReadingBadge tone={Number(d.pct) > DISCOUNT_FLAG_PCT ? 'danger' : 'neutral'}>{`${Number(d.pct)}%`}</ReadingBadge>,
                },
              }))} />
          )}
        </ReadingCard>
      </ReadingGrid>
    </section>
  );
}
