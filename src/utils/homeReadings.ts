/**
 * The day's readings (seen-reports-by-role-study.md, section 2 and phase 3,
 * ف10): one definition each, for every home page and the orders desk. Pure:
 * the screens load the orders, these count them.
 */
import type { WorkflowStage } from '../types/expansion';
import { getOrderPhase, type OrderStatusLike } from './orderStage';
import { isLateOrder, localDateKey } from './orderLateness';

export interface HomeOrder extends OrderStatusLike {
  id: string;
  deliveryDate?: string | null;
  remainingAmount?: number | null;
  assignedTailorId?: string | null;
  orderNumber?: number | string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  totalAmount?: number | null;
  trackingToken?: string | null;
}

const open = (o: HomeOrder, stages: ReadonlyArray<WorkflowStage>) => {
  const p = getOrderPhase(o, stages);
  return p !== 'delivered' && p !== 'cancelled';
};
const sumRemaining = (orders: HomeOrder[]) => orders.reduce((s, o) => s + (Number(o.remainingAmount) || 0), 0);

/** «تسليمات اليوم»: due today and not delivered; and how many of them are ready. */
export function dueToday(orders: HomeOrder[], stages: ReadonlyArray<WorkflowStage>, now: Date = new Date()) {
  const today = localDateKey(now);
  const due = orders.filter((o) => (o.deliveryDate ?? '').slice(0, 10) === today && open(o, stages));
  return { orders: due, ready: due.filter((o) => getOrderPhase(o, stages) === 'ready').length };
}

/** The orders desk's «جاهز للتسليم اليوم» (section 3.4): ready and due today, with what they still owe. */
export function readyDueToday(orders: HomeOrder[], stages: ReadonlyArray<WorkflowStage>, now: Date = new Date()) {
  const ready = dueToday(orders, stages, now).orders.filter((o) => getOrderPhase(o, stages) === 'ready');
  return { orders: ready, remaining: sumRemaining(ready) };
}

/** «المتأخر حسب الخياط»: late orders (orderLateness) by tailor, the most first; no tailor last. */
export function lateByTailor(orders: HomeOrder[], stages: ReadonlyArray<WorkflowStage>, now: Date = new Date()) {
  const counts = new Map<string | null, number>();
  for (const o of orders) {
    if (!isLateOrder(o, stages, now)) continue;
    const k = o.assignedTailorId || null;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([tailorId, count]) => ({ tailorId, count }))
    .sort((a, b) => (a.tailorId === null ? 1 : 0) - (b.tailorId === null ? 1 : 0) || b.count - a.count);
}

/** Days for «جاهز وما انستلم» (question 4's default). */
export const READY_NOT_COLLECTED_DAYS = 3;

/**
 * «جاهز وما انستلم»: ready for `days` calendar days or more (since: when it reached a
 * ready stage, from its history), with what is still owed on them.
 */
export function readyNotCollected(
  orders: HomeOrder[], stages: ReadonlyArray<WorkflowStage>, since: ReadonlyMap<string, string>,
  now: Date = new Date(), days: number = READY_NOT_COLLECTED_DAYS,
) {
  // Calendar days: ready on the 2nd is three days on the 5th, whatever the hour.
  const cutoff = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
  const list = orders.filter((o) => {
    if (getOrderPhase(o, stages) !== 'ready') return false;
    const at = since.get(o.id);
    return !!at && localDateKey(new Date(at)) <= cutoff;
  });
  return { orders: list, remaining: sumRemaining(list) };
}

/** «المطلوب تحصيله عند التسليم»: ready orders with something left to pay. */
export function collectOnDelivery(orders: HomeOrder[], stages: ReadonlyArray<WorkflowStage>) {
  const list = orders.filter((o) => getOrderPhase(o, stages) === 'ready' && (Number(o.remainingAmount) || 0) > 0);
  return { orders: list, remaining: sumRemaining(list) };
}

/** «حمل المشغل»: per tailor, how many open orders are at each work stage (received / in progress). */
export function workshopLoad(orders: HomeOrder[], stages: ReadonlyArray<WorkflowStage>) {
  const stageKeys = [...stages]
    .filter((s) => s.phase === 'received' || s.phase === 'in_progress')
    .sort((a, b) => a.sort - b.sort)
    .map((s) => s.stage_key);
  const rows = new Map<string | null, { tailorId: string | null; counts: Record<string, number>; total: number }>();
  for (const o of orders) {
    const key = o.status_key ?? o.statusKey ?? o.status ?? '';
    if (!stageKeys.includes(key)) continue;
    const t = o.assignedTailorId || null;
    const row = rows.get(t) ?? { tailorId: t, counts: {}, total: 0 };
    row.counts[key] = (row.counts[key] || 0) + 1;
    row.total += 1;
    rows.set(t, row);
  }
  return {
    stageKeys,
    rows: [...rows.values()].sort((a, b) => (a.tailorId === null ? 1 : 0) - (b.tailorId === null ? 1 : 0) || b.total - a.total),
  };
}
