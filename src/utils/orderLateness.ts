/**
 * «متأخر» (seen-reports-by-role-study.md, ف1, Q3): the delivery date has
 * passed and the order is not delivered (nor cancelled). One definition for
 * the reports and, later, the home pages -- it replaces «older than 7 days».
 */
import type { WorkflowStage } from '../types/expansion';
import { getOrderPhase, type OrderStatusLike } from './orderStage';

/** The local day as YYYY-MM-DD. */
export function localDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function isLateOrder(
  order: OrderStatusLike & { deliveryDate?: string | null },
  stages: ReadonlyArray<WorkflowStage>,
  now: Date = new Date(),
): boolean {
  const due = (order.deliveryDate ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return false;
  const phase = getOrderPhase(order, stages);
  if (phase === 'delivered' || phase === 'cancelled') return false;
  return due < localDateKey(now);
}
