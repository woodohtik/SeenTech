/**
 * seen-order-page-no-scroll-task.md: «إنشاء طلب جديد» is this page, not a
 * window over another one. It shows the one TailoringOrderForm at the
 * content's full width; the page scrolls and the form's button bar stays at
 * the bottom of the screen.
 *
 *   /orders/new?from=orders|customers|pos&customerId=<id>
 *   state: { lines }  -- «كرر الطلب»'s lines to start from
 *
 * × and Esc go back where the staff member came from. After a save: from
 * the till, its receipt here (as before); otherwise the orders list, which
 * puts the new order first (offline too: it is handed over, not re-read).
 */
import React, { useCallback, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import TailoringOrderForm from '../TailoringOrderForm';

export type NewOrderFrom = 'orders' | 'customers' | 'pos';

export function newOrderBackTo(from: string | null): string {
  return from === 'pos' ? '/sales' : from === 'customers' ? '/customers' : '/orders';
}

export function newOrderPath(from: NewOrderFrom, customerId?: string | null): string {
  const q = new URLSearchParams({ from });
  if (customerId) q.set('customerId', customerId);
  return `/orders/new?${q.toString()}`;
}

/** What the orders list gets after a save (see Orders.tsx). */
export interface CreatedOrderHandoff {
  order: Record<string, any>;
  queuedOffline: boolean;
}

/**
 * Whether the orders list puts the handed-over order first. Not when the list
 * it has just read from the server already has it: that copy carries its
 * lines' ids (the cutting needs them), the save's reply does not -- golden
 * path 05 failed on it. An order saved offline is not on the server yet.
 */
export function takeCreatedOrder(handoff: CreatedOrderHandoff, listed: ReadonlyArray<{ id: string }>): boolean {
  return handoff.queuedOffline || !listed.some((o) => o.id === handoff.order.id);
}

export default function NewOrderPage({ tenantId }: { tenantId: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const from = params.get('from');
  const fromPos = from === 'pos';
  const lines = (location.state as { lines?: Record<string, any>[] } | null)?.lines;
  const created = useRef<CreatedOrderHandoff | null>(null);

  const onCreated = useCallback((order: Record<string, any>, meta: { queuedOffline: boolean }) => {
    created.current = { order, queuedOffline: meta.queuedOffline };
  }, []);

  const onClose = useCallback(() => {
    if (created.current && !fromPos) {
      navigate('/orders', { replace: true, state: { createdOrder: created.current } });
      return;
    }
    // Opened from a page of the app: back to it as it was; opened by a link: the page it names.
    if (location.key !== 'default') navigate(-1);
    else navigate(newOrderBackTo(from), { replace: true });
  }, [navigate, location.key, from, fromPos]);

  return (
    <div className="w-full min-w-0">
      <TailoringOrderForm
        onClose={onClose}
        tenantId={tenantId}
        initialCustomerId={params.get('customerId') || undefined}
        initialLines={lines}
        showReceipt={fromPos}
        onCreated={onCreated}
      />
    </div>
  );
}
