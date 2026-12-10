import React from 'react';
import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';
import { PriceDisplay } from '../PriceDisplay';
import { dateText } from '../../lib/dateText';
import { getStageLabel } from '../../utils/orderStage';
import type { Order } from '../../types';
import type { WorkflowStage } from '../../types/expansion';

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
  return (
    <section data-testid="report-recent-orders" className="bg-surface p-4 main-640:p-8 rounded-2xl border border-border shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm main-640:text-lg font-black text-content">{t('dashboard.recent_orders')}</h3>
        <Link to="/orders" className="min-h-11 inline-flex items-center text-sm font-bold text-brand hover:underline">{t('dashboard.view_all')}</Link>
      </div>
      {rows.length === 0 ? <p className="text-sm font-bold text-content-muted">{t('common.no_data')}</p> : (
        <ul className="space-y-1.5">
          {rows.map((o) => (
            <li key={o.id}>
              <Link to={`/orders?id=${o.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border border-border hover:bg-surface-muted">
                <span className="font-black text-content tabular-nums">#{o.orderNumber}</span>
                <span className="font-bold text-content">{o.customerName}</span>
                <span className="text-sm text-content-muted">{dateText(o.orderDate)}</span>
                <span className="text-sm font-bold text-content-muted">{getStageLabel(o.status, stages, lang)}</span>
                <span className="ms-auto font-black text-content"><PriceDisplay amount={Number(o.totalAmount) || 0} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
