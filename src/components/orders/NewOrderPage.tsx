/**
 * «طلب جديد» is this page, /orders/new, one page (seen-order-one-page-customer-task.md):
 *
 *   /orders/new?from=orders|customers|pos|home|start   the order, its customer chosen in the strip's field
 *   …&customerId=<id>                                  the customer chosen: whoever opens it with one
 *                                                      (the customers page, «كرر الطلب», the till) and
 *                                                      the field itself (by replace: F5 keeps them, the
 *                                                      browser's back does not walk through each choice)
 *   …&customerId=<id>&line=<n>                         a piece's measurements and preferences (a step)
 *   state: { lines }  -- «كرر الطلب»'s lines to start from
 *
 * An old address with pick=1 («تغيير العميل» of the page before) opens the order, its customer chosen.
 * A piece's page is its own address, so the browser's back returns to the order, which stays loaded
 * under it; with no customer it does not open (the form says «اختر العميل أول»).
 *
 * The header's way back and Esc: one step back. «إلغاء» and a saved order's
 * «إغلاق»: out, to where the staff member came from. After a save: from the
 * till, its receipt here (as before); otherwise the orders list, which puts
 * the new order first (offline too: it is handed over, not re-read).
 */
import React, { useCallback, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import TailoringOrderForm from '../TailoringOrderForm';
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
  // Kept in the state once known: choosing a customer replaces the address, and its new key says nothing.
  const rooted = state.rooted !== undefined ? !!state.rooted : location.key !== 'default';
  const customerId = params.get('customerId') || '';
  const lineParam = params.get('line');
  const line = customerId && lineParam !== null && /^\d+$/.test(lineParam) ? Number(lineParam) : null;
  const created = useRef<CreatedOrderHandoff | null>(null);
  // «طلب جديد» after a save: a new form, empty.
  const [formKey, setFormKey] = useState(0);

  const address = useCallback((next: { customerId?: string; line?: number }) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (next.customerId) q.set('customerId', next.customerId);
    if (next.line !== undefined) q.set('line', String(next.line));
    return `/orders/new?${q.toString()}`;
  }, [from]);

  // Saved: the summary with «طباعة الإيصال» stays here after any order, not only the till's
  // (seen-remove-pos-mens-tailoring-task.md, phase 3); the way back is out, and says so.
  const [saved, setSaved] = useState(false);
  const onCreated = useCallback((order: Record<string, any>, meta: { queuedOffline: boolean }) => {
    created.current = { order, queuedOffline: meta.queuedOffline };
    setSaved(true);
  }, []);

  /**
   * «طلب جديد» on the screen after a save (seen-order-invoice-partial-payment-task.md, phase 3-B): an empty
   * order in place of the saved one, the cursor in its customer field, at the same depth, so its way back
   * still leaves. The saved order is behind it now: nothing is handed over, and the next save starts afresh.
   */
  const newOrder = useCallback(() => {
    created.current = null;
    setSaved(false);
    setFormKey((k) => k + 1);
    navigate(address({}), { replace: true, state: { steps, rooted } });
  }, [navigate, address, steps, rooted]);

  /** Out: back to the page the staff member came from, as it was; opened by a link: the page it names. */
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

  /** One step back; from the order, out. A saved order has no step to go back to. */
  const back = useCallback(() => {
    if (created.current || steps === 0) leave();
    else navigate(-1);
  }, [navigate, steps, leave]);

  /** The field chose (or cleared) the customer: the address says who, in place. */
  const onCustomerChange = useCallback((id: string) => {
    navigate(address({ customerId: id || undefined }), { replace: true, state: { ...state, rooted } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, address, rooted, location.key]);

  /** A piece's page opens as a step, and closes one step back (by a link: in place). */
  const onMeasureLine = useCallback((index: number | null) => {
    if (index !== null) {
      if (customerId) navigate(address({ customerId, line: index }), { state: { ...state, steps: steps + 1, rooted } });
    } else if (steps > 0) navigate(-1);
    else navigate(address({ customerId }), { replace: true, state: { ...state, rooted } });
    // The step's own state, read when it moves on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, steps, rooted, address, navigate, location.key]);

  // A saved order leaves to the orders list, except the till's and «الوصول السريع»'s (see `leave`): the label says where.
  const backLabel = t(orderBackLabelKey(saved && from !== 'pos' && from !== 'start' ? 'orders' : from));
  return (
    // The window's height (phases 3 and 4 of the no-scroll task): the order and a piece's page fill it.
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
      <TailoringOrderForm
        key={formKey}
        onClose={back}
        onCancel={leave}
        backLabel={backLabel}
        tenantId={tenantId}
        initialCustomerId={customerId || undefined}
        initialLines={state.lines}
        showReceipt
        onCreated={onCreated}
        onNewOrder={newOrder}
        onCustomerChange={onCustomerChange}
        measureLine={line}
        onMeasureLine={onMeasureLine}
      />
    </div>
  );
}
