import { useState, type Dispatch, type SetStateAction } from 'react';
import type { TFunction, i18n as I18n } from 'i18next';
import { supabase } from '../../lib/supabase/client';
import { dbRefusalMessage } from '../../lib/appErrors';
import type { Order } from '../../types';
import CancelOrderModal from './CancelOrderModal';

/**
 * Cancelling an order (moved from Orders.tsx): seen-readiness-fixes-task.md
 * P1.4 / OPERATIONS-03 -- confirmed, with a reason, and any money paid given
 * back (cancel_order), in cash or by transfer (round 5 M1).
 */
export function useOrderCancel({ i18n, t, setOrders, setSelectedOrder, toastSuccess, toastError }: {
  i18n: I18n;
  t: TFunction<'translation', undefined>;
  setOrders: Dispatch<SetStateAction<Order[]>>;
  setSelectedOrder: Dispatch<SetStateAction<Order | null>>;
  toastSuccess: (message: string) => void;
  toastError: (message: unknown) => void;
}) {
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  const confirmCancel = async (refundMethod: 'cash' | 'bank_transfer' = 'cash') => {
    if (!cancelTarget || cancelReason.trim().length < 3) return;
    setIsCancelling(true);
    try {
      const { data, error } = await supabase.rpc('cancel_order', {
        p_operation_id: globalThis.crypto.randomUUID(),
        p_order_id: cancelTarget.id,
        p_reason: cancelReason.trim(), p_refund_method: refundMethod, // round 5 M1
      });
      if (error) throw error;
      const patch = (o: Order) => (o.id === cancelTarget.id ? { ...o, status: 'cancelled' as any } : o);
      setOrders(prev => prev.map(patch));
      setSelectedOrder(prev => (prev ? patch(prev) : prev));
      toastSuccess(Number(data?.refunded) > 0
        ? t(data?.refund_method === 'bank_transfer' ? 'orders.cancel_done_refunded_transfer' : 'orders.cancel_done_refunded', { amount: Number(data.refunded).toFixed(2) })
        : t('orders.cancel_done'));
      setCancelTarget(null);
    } catch (error) {
      toastError(dbRefusalMessage(error) ?? t('orders.cancel_failed'));
    } finally {
      setIsCancelling(false);
    }
  };

  const startCancel = (order: Order) => { setCancelReason(''); setCancelTarget(order); };

  const cancelModal = cancelTarget ? (
    <CancelOrderModal
      i18n={i18n}
      t={t}
      cancelTarget={cancelTarget}
      cancelReason={cancelReason}
      setCancelReason={setCancelReason}
      confirmCancel={confirmCancel}
      isCancelling={isCancelling}
      setCancelTarget={setCancelTarget}
    />
  ) : null;

  return { startCancel, cancelModal };
}
