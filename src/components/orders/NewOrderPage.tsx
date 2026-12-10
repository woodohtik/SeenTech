/**
 * «طلب جديد» is this page, /orders/new, in steps (seen-order-page-no-scroll-task.md;
 * seen-order-flow-customer-first-task.md):
 *
 *   /orders/new?from=orders|customers|pos|home|start         the customer first (OrderCustomerPick)
 *   …&customerId=<id>                                  the order (the one TailoringOrderForm)
 *   …&customerId=<id>&pick=1                           «تغيير العميل»: the pick again, the order kept behind it
 *   …&customerId=<id>&line=<n>                         a piece's measurements and preferences
 *   state: { lines }  -- «كرر الطلب»'s lines to start from
 *
 * Each step is an address, so the browser's back goes one step back; the
 * order stays loaded under the pick and the piece's page, and loses nothing.
 * Whoever opens it with a customer (the customers page, «كرر الطلب») starts
 * on the order, as before.
 *
 * The header's way back and Esc: one step back. «إلغاء» and a saved order's
 * «إغلاق»: out of the steps, to where the staff member came from. After a
 * save: from the till, its receipt here (as before); otherwise the orders
 * list, which puts the new order first (offline too: it is handed over, not
 * re-read).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import TailoringOrderForm from '../TailoringOrderForm';
import { OrderCustomerPick } from './OrderCustomerPick';
import { orderBackLabelKey } from './OrderPageHeader';
import { newOrderBackTo, newOrderPath, type NewOrderFrom } from './newOrderPath';

export { newOrderBackTo, newOrderPath, type NewOrderFrom };

/** What the orders list gets after a save (see Orders.tsx). */
export interface CreatedOrderHandoff {
  order: Record<string, any>;
  queuedOffline: boolean;
}

/**
 * Whether the orders list puts the handed-over order first: only an order
 * saved offline, which the server does not have yet. Saved online, the list
 * reads the server again instead -- the save's reply has no ids on its lines,
 * and the cutting needs them (golden path 05 failed on it, line_key "idx-0").
 */
export function takeCreatedOrder(handoff: CreatedOrderHandoff): boolean {
  return handoff.queuedOffline;
}

/** What each step's address carries: the lines to start from, and how deep in the steps it is. */
interface StepState {
  lines?: Record<string, any>[];
  /** The steps of this order behind this one. */
  steps?: number;
  /** The first step was opened from a page of the app (not by a link): going back past it stays in the app. */
  rooted?: boolean;
}

export default function NewOrderPage({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const from = params.get('from');
  const fromPos = from === 'pos';
  const state = (location.state as StepState | null) || {};
  const steps = Number(state.steps) || 0;
  const rooted = steps > 0 ? !!state.rooted : location.key !== 'default';
  const customerId = params.get('customerId') || '';
  const picking = !customerId || params.get('pick') === '1';
  const lineParam = params.get('line');
  const line = !picking && lineParam !== null && /^\d+$/.test(lineParam) ? Number(lineParam) : null;
  const created = useRef<CreatedOrderHandoff | null>(null);
  /** «تغيير العميل»: the customer chosen on the pick, applied once the pick's own step is left. */
  const changedTo = useRef<string | null>(null);

  const address = useCallback((next: { customerId?: string; pick?: boolean; line?: number }) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (next.customerId) q.set('customerId', next.customerId);
    if (next.pick) q.set('pick', '1');
    if (next.line !== undefined) q.set('line', String(next.line));
    return `/orders/new?${q.toString()}`;
  }, [from]);
  /** One step deeper: a new address, so the browser's back returns here. */
  const deeper = useCallback((to: string) => navigate(to, { state: { ...state, steps: steps + 1, rooted } }),
    // The step's own state, read when it moves on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigate, steps, rooted, location.key]);

  // Saved: the summary with «طباعة الإيصال» stays here after any order, not only the till's
  // (seen-remove-pos-mens-tailoring-task.md, phase 3); the way back is out, and says so.
  const [saved, setSaved] = useState(false);
  const onCreated = useCallback((order: Record<string, any>, meta: { queuedOffline: boolean }) => {
    created.current = { order, queuedOffline: meta.queuedOffline };
    setSaved(true);
  }, []);

  /**
   * «طلب جديد» on the screen after a save (seen-order-invoice-partial-payment-task.md, phase 3-B): the pick
   * of a customer in place of the saved order, at the same depth of the steps, so its way back still leaves
   * them. The saved order is behind it now: nothing is handed over, and the next save starts afresh.
   */
  const newOrder = useCallback(() => {
    created.current = null;
    setSaved(false);
    navigate(address({}), { replace: true, state: { steps, rooted } });
  }, [navigate, address, steps, rooted]);

  /** Out of the steps: back to the page the staff member came from, as it was; opened by a link: the page it names. */
  const leave = useCallback(() => {
    // Started from «الوصول السريع»: back to it once saved (question 7 of the quick-start task).
    if (created.current && from === 'start') { navigate(newOrderBackTo(from), { replace: true }); return; }
    if (created.current && !fromPos) {
      navigate('/orders', { replace: true, state: { createdOrder: created.current } });
      return;
    }
    if (rooted) navigate(-(steps + 1));
    else navigate(newOrderBackTo(from), { replace: true });
  }, [navigate, rooted, steps, from, fromPos]);

  /** One step back; from the first step, out. A saved order has no step to go back to. */
  const back = useCallback(() => {
    if (created.current || steps === 0) leave();
    else navigate(-1);
  }, [navigate, steps, leave]);

  const onPick = useCallback((id: string) => {
    if (!customerId) { deeper(address({ customerId: id })); return; }
    // Opened on the pick by a link: no step behind it to go back to.
    if (steps === 0) { navigate(address({ customerId: id }), { replace: true, state: location.state }); return; }
    // The order is behind this pick: go back to it, then give it the new customer in the same step.
    changedTo.current = id;
    navigate(-1);
  }, [customerId, steps, deeper, address, navigate, location.state]);

  /** A piece's page opens as a step, and closes one step back (by a link: in place). */
  const onMeasureLine = useCallback((index: number | null) => {
    if (index !== null) deeper(address({ customerId, line: index }));
    else if (steps > 0) navigate(-1);
    else navigate(address({ customerId }), { replace: true, state: location.state });
  }, [customerId, steps, deeper, address, navigate, location.state]);

  useEffect(() => {
    if (picking || !changedTo.current) return;
    const id = changedTo.current;
    changedTo.current = null;
    if (id !== customerId) navigate(address({ customerId: id }), { replace: true, state });
    // Runs when the pick's step is left.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking, customerId]);

  // A saved order leaves to the orders list, except the till's and «الوصول السريع»'s (see `leave`): the label says where.
  const backLabel = t(steps > 0 && !saved ? 'orders.back_to_pick' : orderBackLabelKey(saved && from !== 'pos' && from !== 'start' ? 'orders' : from));
  return (
    // The window's height (phases 3 and 4 of the no-scroll task): the order and a piece's page fill it; the pick scrolls inside it.
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
      {customerId && (
        <div hidden={picking} className="flex min-h-0 flex-1 flex-col">
          <TailoringOrderForm
            onClose={back}
            onCancel={leave}
            backLabel={backLabel}
            tenantId={tenantId}
            initialCustomerId={customerId}
            initialLines={state.lines}
            showReceipt
            onCreated={onCreated}
            onNewOrder={newOrder}
            behind={picking}
            onChangeCustomer={() => deeper(address({ customerId, pick: true }))}
            measureLine={line}
            onMeasureLine={onMeasureLine}
          />
        </div>
      )}
      {picking && (
        <div className="min-h-0 flex-1 overflow-y-auto pb-6" data-order-pick-scroll>
          <OrderCustomerPick
            tenantId={tenantId}
            backLabel={t(customerId ? 'orders.back_to_order' : orderBackLabelKey(from))}
            onBack={back}
            onPick={onPick}
          />
        </div>
      )}
    </div>
  );
}
