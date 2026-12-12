import React from 'react';
import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';
import { PriceDisplay } from '../PriceDisplay';
import { dateText } from '../../lib/dateText';
import { getStageLabel } from '../../utils/orderStage';
import type { Order } from '../../types';
import type { WorkflowStage } from '../../types/expansion';
import { ShoppingBag } from 'lucide-react';
import { ReadingCard } from '../readings/ReadingCard';
import { ReadingRows } from '../readings/ReadingRows';
import { ReadingEmpty } from '../readings/ReadingEmpty';

/** The period's latest orders, newest first. */
export function latestOrders(orders: Order[], n = 5): Order[] {
  return [...orders].sort((a, b) => String(b.orderDate || '').localeCompare(String(a.orderDate || ''))).slice(0, n);
}

/**
 * «آخر الطلبات» (seen-role-readings-gaps-task.md, Q2): moved here from the
 * owner's «الرئيسية» -- the period's five latest orders, each opening on the
 * orders page.
 */
export function RecentOrders({ t, orders, stages, lang }: { t: TFunction; orders: Order[]; stages: WorkflowStage[]; lang: string }) {
  const rows = latestOrders(orders);
  // A ReadingCard with rows (seen-readings-design-task.md), each opening its order.
  return (
    <ReadingCard testId="report-recent-orders" title={t('dashboard.recent_orders')} icon={<ShoppingBag aria-hidden="true" />}
      action={<Link to="/orders" className="inline-flex min-h-11 items-center text-sm font-bold text-brand hover:underline">{t('dashboard.view_all')}</Link>}>
      {rows.length === 0 ? <ReadingEmpty>{t('common.no_data')}</ReadingEmpty> : (
        <ReadingRows rows={rows.map((o) => ({
          key: o.id,
          to: `/orders?id=${o.id}`,
          label: <><span className="tabular-nums">#{o.orderNumber}</span> {o.customerName}</>,
          meta: <>{dateText(o.orderDate)} · {getStageLabel(o.status, stages, lang)}</>,
          value: <PriceDisplay amount={Number(o.totalAmount) || 0} />,
        }))} />
      )}
    </ReadingCard>
  );
}
