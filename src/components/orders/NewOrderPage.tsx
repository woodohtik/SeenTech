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
import { useTranslation } from 'react-i18next';
import TailoringOrderForm from '../TailoringOrderForm';
import { orderBackLabelKey } from './OrderPageHeader';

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
 * Whether the orders list puts the handed-over order first: only an order
 * saved offline, which the server does not have yet. Saved online, the list
 * reads the server again instead -- the save's reply has no ids on its lines,
 * and the cutting needs them (golden path 05 failed on it, line_key "idx-0").
 */
export function takeCreatedOrder(handoff: CreatedOrderHandoff): boolean {
  return handoff.queuedOffline;
}

export default function NewOrderPage({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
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
        backLabel={t(orderBackLabelKey(from))}
        tenantId={tenantId}
        initialCustomerId={params.get('customerId') || undefined}
        initialLines={lines}
        showReceipt={fromPos}
        onCreated={onCreated}
      />
    </div>
  );
}
