/**
 * seen-mobile-first-task.md, phase 2: what «الطلبات» shows on the phone, as pure rules -- the chips over
 * the list and the card's one button. The screen is OrdersMobile.tsx (this file's name differs from it in more than case: Windows).
 */
import type { WorkflowStage } from '../../../types/expansion';
import { getOrderPhase } from '../../../utils/orderStage';
import { isLateOrder } from '../../../utils/orderLateness';
import type { Chip } from '../../mobile/list/ChipFilterBar';

type OrderLike = { status?: string | null; deliveryDate?: string | null; trackingToken?: string | null };

const phaseOf = (key: string, stages: ReadonlyArray<WorkflowStage>) => getOrderPhase({ status: key }, stages);
const isDone = (key: string, stages: ReadonlyArray<WorkflowStage>) => ['delivered', 'cancelled'].includes(phaseOf(key, stages));

/** The card's one button: hand it over, move it on, or message the customer of a late one. */
export type CardAction = { kind: 'deliver'; to: string } | { kind: 'next'; to: string } | { kind: 'message' };

export function cardAction(order: OrderLike, stages: ReadonlyArray<WorkflowStage>, statuses: readonly string[], now: Date = new Date()): CardAction | null {
  const status = order.status ?? '';
  const phase = getOrderPhase(order, stages);
  if (phase === 'delivered' || phase === 'cancelled') return null;
  const delivered = statuses.find((s) => phaseOf(s, stages) === 'delivered');
  if (phase === 'ready') return delivered ? { kind: 'deliver', to: delivered } : null;
  if (order.trackingToken && isLateOrder(order, stages, now)) return { kind: 'message' };
  const next = statuses[statuses.indexOf(status) + 1];
  if (!next || phaseOf(next, stages) === 'cancelled') return null;
  return phaseOf(next, stages) === 'delivered' ? { kind: 'deliver', to: next } : { kind: 'next', to: next };
}

/** The chip chosen: every order, the late ones, or one stage. */
export type OrdersChip = 'all' | 'late' | string;

export function chipMatches(chip: OrdersChip, order: OrderLike, stages: ReadonlyArray<WorkflowStage>, now: Date = new Date()): boolean {
  if (chip === 'all') return true;
  if (chip === 'late') return isLateOrder(order, stages, now);
  return order.status === chip;
}

/**
 * «الكل», each stage on the way that has orders in the list (in the stages' order, with its count; the
 * chosen one even at none), and «متأخر» when any is late.
 */
export function orderChips(
  orders: OrderLike[], stages: ReadonlyArray<WorkflowStage>, statuses: readonly string[], now: Date,
  label: (key: string) => string, chosen: OrdersChip,
): Chip[] {
  const chips: Chip[] = [{ key: 'all', label: label('all'), count: orders.length }];
  for (const key of statuses) {
    if (isDone(key, stages)) continue;
    const count = orders.filter((o) => o.status === key).length;
    if (count > 0 || key === chosen) chips.push({ key, label: label(key), count });
  }
  const late = orders.filter((o) => isLateOrder(o, stages, now)).length;
  if (late > 0 || chosen === 'late') chips.push({ key: 'late', label: label('late'), count: late });
  return chips;
}
