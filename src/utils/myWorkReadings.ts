/**
 * «شغلي» (seen-reports-by-role-study.md, sections 3.5 and 3.6, phase 4):
 * the tailor's and the cutter's readings. Pure: the page loads the rows.
 * Prices and amounts never pass through here, only pieces and dates.
 */
import type { WorkflowStage } from '../types/expansion';
import { getOrderPhase, type OrderStatusLike } from './orderStage';
import { isLateOrder, localDateKey } from './orderLateness';

export interface MyOrder extends OrderStatusLike {
  id: string;
  orderNumber: number | string | null;
  customerName: string | null;
  deliveryDate: string | null;
  /** The order's pieces (its lines' quantities). */
  pieces: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const keyOf = (o: OrderStatusLike) => o.status_key ?? o.statusKey ?? o.status ?? '';
const openPhase = (o: MyOrder, stages: ReadonlyArray<WorkflowStage>) => {
  const p = getOrderPhase(o, stages);
  return p !== 'delivered' && p !== 'cancelled';
};
const notReady = (o: MyOrder, stages: ReadonlyArray<WorkflowStage>) => {
  const p = getOrderPhase(o, stages);
  return p === 'received' || p === 'in_progress';
};
const byDate = (a: MyOrder, b: MyOrder) =>
  (a.deliveryDate ?? '9999').localeCompare(b.deliveryDate ?? '9999') || Number(a.orderNumber || 0) - Number(b.orderNumber || 0);

/** «طلباتي حسب المرحلة»: the pieces of my open orders in each stage, in the stages' order. */
export function byStage(orders: MyOrder[], stages: ReadonlyArray<WorkflowStage>) {
  const by = new Map<string, { pieces: number; orders: number }>();
  for (const o of orders) {
    if (!openPhase(o, stages)) continue;
    const k = keyOf(o);
    const e = by.get(k) ?? { pieces: 0, orders: 0 };
    e.pieces += o.pieces; e.orders += 1;
    by.set(k, e);
  }
  const sortOf = (k: string) => stages.find((s) => s.stage_key === k)?.sort ?? 999;
  return [...by].map(([key, e]) => ({ key, ...e })).sort((a, b) => sortOf(a.key) - sortOf(b.key));
}

/** «المطلوب تسليمه اليوم وبكرة»: not yet ready, due today or tomorrow, the soonest first. */
export function dueSoon(orders: MyOrder[], stages: ReadonlyArray<WorkflowStage>, now: Date = new Date()) {
  const today = localDateKey(now);
  const tomorrow = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  return orders.filter((o) => {
    const d = (o.deliveryDate ?? '').slice(0, 10);
    return (d === today || d === tomorrow) && notReady(o, stages);
  }).sort(byDate);
}

/** «المتأخر عندي» (question 3): past its date and not yet ready -- once ready it waits for the customer, not the tailor. */
export function lateMine(orders: MyOrder[], stages: ReadonlyArray<WorkflowStage>, now: Date = new Date()) {
  return orders.filter((o) => notReady(o, stages) && isLateOrder(o, stages, now)).sort(byDate);
}

/**
 * «إنجازي»: pieces that reached ready today, in the last 7 days, and this
 * month -- each order once, at its first ready (order_history).
 */
export function donePieces(readyRows: ReadonlyArray<{ order_id: string; at: string }>, pieces: ReadonlyMap<string, number>, now: Date = new Date()) {
  const first = new Map<string, string>();
  for (const r of readyRows) if (!first.has(r.order_id) || r.at < first.get(r.order_id)!) first.set(r.order_id, r.at);
  const today = localDateKey(now);
  const weekFrom = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
  const monthFrom = localDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const out = { today: 0, week: 0, month: 0 };
  for (const [id, at] of first) {
    const day = localDateKey(new Date(at));
    const n = pieces.get(id) ?? 1;
    if (day === today) out.today += n;
    if (day >= weekFrom && day <= today) out.week += n;
    if (day >= monthFrom && day <= today) out.month += n;
  }
  return out;
}

/**
 * «للقص» (section 3.6): the orders at cutting (status «cutting»), the soonest
 * first, each with its cloth and metres (the lines' consumed metres) and
 * whether its cloth is short (an open fabric shortage).
 */
export function cuttingList(
  orders: MyOrder[],
  lines: ReadonlyArray<{ order_id: string; fabric_id: string | null; consumed_meters: number | string | null }>,
  fabricNames: ReadonlyMap<string, string>,
  shortOrders: ReadonlySet<string>,
) {
  return orders.filter((o) => o.status === 'cutting').sort(byDate).map((order) => {
    const by = new Map<string, number>();
    for (const l of lines) {
      if (l.order_id !== order.id || !l.fabric_id) continue;
      by.set(l.fabric_id, (by.get(l.fabric_id) || 0) + (Number(l.consumed_meters) || 0));
    }
    return {
      order,
      fabrics: [...by].map(([id, m]) => ({ name: fabricNames.get(id) ?? '', meters: round2(m) })),
      short: shortOrders.has(order.id),
    };
  });
}
