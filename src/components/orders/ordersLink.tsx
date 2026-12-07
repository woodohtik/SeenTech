/**
 * What a link to «الطلبات» carries (seen-quick-start-and-no-scroll-order-task.md,
 * phases 1 and 2), read once as the page opens:
 *   ?tab=completed   the finished orders' list («المنتهية», from /my-work's tabs)
 *   ?q=…             the search box filled («الوصول السريع»'s search); an order
 *                    number that names one order opens it
 *   ?due=today       «طلبات اليوم»: the open orders due today or before it
 */
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { localDateKey } from '../../utils/orderLateness';

export interface OrdersLink { q: string; tab: 'active' | 'completed'; dueToday: boolean }

export function readOrdersLink(search: string = window.location.search): OrdersLink {
  const p = new URLSearchParams(search);
  return { q: (p.get('q') ?? '').trim(), tab: p.get('tab') === 'completed' ? 'completed' : 'active', dueToday: p.get('due') === 'today' };
}

/** Due today or before it, by the shop's day. An order without a date is not. */
export function isDueByToday(deliveryDate: string | null | undefined, now: Date = new Date()): boolean {
  const day = (deliveryDate ?? '').slice(0, 10);
  return !!day && day <= localDateKey(now);
}

/** The search that came with the link names one order by its number: its details open, once. */
export function useOpenOrderByNumber<T extends { orderNumber?: string | number | null }>(orders: T[], isLoading: boolean, open: (order: T) => void) {
  const wanted = useRef(readOrdersLink().q);
  useEffect(() => {
    if (isLoading || !wanted.current) return;
    const q = wanted.current;
    wanted.current = '';
    const hits = orders.filter((o) => String(o.orderNumber ?? '') === q);
    if (hits.length === 1) open(hits[0]);
    // Runs once, when the list has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);
}

/** The filter «طلبات اليوم» put on the list, seen and removable. */
export function DueTodayChip({ onClear }: { onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <p data-testid="orders-due-today" className="flex min-h-11 flex-wrap items-center gap-2 rounded-2xl border border-border bg-[var(--seen-warning-bg)] ps-4 pe-1 font-bold text-warning">
      <span className="min-w-0 flex-1 break-words">{t('orders.due_today_filter')}</span>
      <button type="button" onClick={onClear} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-bold hover:bg-surface/60">
        <X size={16} aria-hidden="true" />{t('orders.clear_filter')}
      </button>
    </p>
  );
}
