import React, { useState } from 'react';
import type { TFunction, i18n } from 'i18next';
import { CreditCard, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { Order, PaymentMethod, Staff } from '../../types';
import type { WorkflowStage } from '../../types/expansion';
import type { ShiftGate } from '../shift/useShiftGate';
import { getOpenShiftId } from '../../utils/shiftHelper';
import { legacyOrderStatusFor } from '../../services/verticalService';
import { analytics, AnalyticsEvent } from '../../services/analyticsService';
import { applyPaymentResult } from './orderPaymentPatch';
import { SHIFT_CASH_CHANGED_EVENT } from '../../services/tailoringOrderService';
import { dbRefusalMessage, handleFirestoreError, OperationType } from '../../lib/appErrors';
import { isRtlLang } from '../../lib/direction';
import { SettlePaymentMethods } from './SettlePaymentMethods';
import { NumberField } from '../ui/NumberField';
import { SplitPaymentFields } from './SplitPaymentFields';
import { recordOrderPayment } from './recordOrderPayment';
import { splitParts } from '../../utils/splitPayment';

/**
 * «الدفع» on the orders page: moved as it was from inside Orders() (src/components/Orders.tsx),
 * where each render of the page made it a new component and lost the amount typed
 * (seen-order-speed-number-fields-task.md, phase 2 item 5). What it read from the page comes as props.
 */
export interface OrderPaymentModalProps {
  order: Order;
  tenantId: string;
  toastError: (messageOrError: unknown, description?: string | undefined) => void;
  t: TFunction<'translation', undefined>;
  shiftGate: ShiftGate;
  currentStaff: Staff | null;
  workflowStages: WorkflowStage[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  setUnpaidOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  setSelectedOrder: React.Dispatch<React.SetStateAction<Order | null>>;
  i18n: i18n;
  money: (amount: number | null | undefined) => React.JSX.Element;
  pendingStatusUpdate: { id: string; status: string } | null;
  setIsPaymentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPendingStatusUpdate: React.Dispatch<React.SetStateAction<{ id: string; status: string } | null>>;
  /** Recorded: the order with its new numbers, and delivered when this finished it (its invoice opens by itself). */
  onPaid?: (order: Order) => unknown;
}

export default function OrderPaymentModal({ order, tenantId, toastError, t, shiftGate, currentStaff, pendingStatusUpdate, workflowStages, setIsPaymentModalOpen, setOrders, setUnpaidOrders, setSelectedOrder, setPendingStatusUpdate, i18n, money, onPaid }: OrderPaymentModalProps) {
  const [amount, setAmount] = useState(order.remainingAmount || 0);
  const [method, setMethod] = useState<PaymentMethod | 'split'>('cash');
  // «نقدي + شبكة» (seen-split-payment-task.md, phase 2 d): the cash part; the network is the rest.
  const [cash, setCash] = useState(0);
  const split = splitParts(amount, cash);
  const [isProcessing, setIsProcessing] = useState(false);

  const handlePayment = async () => {
    if (amount <= 0) return;
    // لا سقف على الدفعة الجزئية سابقاً -- مبلغ أكبر من المتبقي كان يُقبَل
    // بصمت (newRemainingAmount يُقفَل عند 0 عبر Math.max) فيضيع الفرق الزائد
    // بلا أي تتبّع أو استرجاع.
    if (amount > (order.remainingAmount || 0)) {
      toastError(t('orders.payment_exceeds_remaining', 'المبلغ أكبر من المتبقي على الطلب'));
      return;
    }
    if ((await shiftGate.ensure()) !== 'open') return; // no shift: its window first, not a refusal

    setIsProcessing(true);
    try {
      // seen-cto-code-review-2026-11-13.md C9: this used to update
      // `orders.history`/`orders.items` directly -- neither is a real
      // column; a client-only fetch interceptor (supabase/client.ts)
      // silently packed them into `notes` as a JSON blob instead, so
      // this "history" never existed as a real, queryable audit trail.
      // record_order_payment locks the order row, caps the amount at
      // the live remaining balance, writes a real payments +
      // order_history row, and -- when this payment brings the
      // balance to zero and a status transition is pending -- applies
      // that transition in the same atomic call.
      const operationId = globalThis.crypto.randomUUID();
      // seen-status-fix-regressions-task.md item 5: same attribution fix
      // as handleQuickPayment above.
      const shiftId = await getOpenShiftId(tenantId, currentStaff?.id);
      // One way: record_order_payment; cash + network: both parts in one call, or neither.
      const { data: result, parts } = await recordOrderPayment({
        operationId, orderId: order.id, amount, method, cash, shiftId, t: t as any,
        note: (m) => t('orders.payment_completed_note', { amount, method: t(`common.payment_methods.${m}`, m), remaining: Math.max(0, (order.remainingAmount || 0) - amount) }),
        completeStatus: pendingStatusUpdate ? legacyOrderStatusFor(pendingStatusUpdate.status, workflowStages) : null,
        completeStatusKey: pendingStatusUpdate ? pendingStatusUpdate.status : null,
      });

      if (result.completed) {
        // Track Order Delivered
        analytics.track(AnalyticsEvent.ORDER_DELIVERED, {
          order_id: order.id,
          customer_id: order.customerId,
          total_amount: order.totalAmount
        });
      }

      setIsPaymentModalOpen(false);
      // The lists and the open details window take the server's numbers, and the stage when this payment finished the order.
      const paid = <T extends Order | null>(o: T) => applyPaymentResult(o, order.id, result, pendingStatusUpdate?.status ?? null, parts) as T;
      setOrders(prev => prev.map(paid)); setUnpaidOrders(prev => (Number(result.remaining_amount) <= 0 ? prev.filter(o => o.id !== order.id) : prev.map(paid)));
      setSelectedOrder(paid);
      window.dispatchEvent(new Event(SHIFT_CASH_CHANGED_EVENT)); // the shift's balance at the head of the screen
      setPendingStatusUpdate(null);
      void onPaid?.(paid(order));
    } catch (error) {
      // P1.3: the server's own reason when it refuses on purpose (no open
      // shift, a cancelled order, more than what is left).
      const refusal = dbRefusalMessage(error);
      if (refusal) { toastError(refusal); return; }
      handleFirestoreError(error as any, OperationType.UPDATE, 'orders');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 main-640:p-6">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsPaymentModalOpen(false)} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={t('orders.complete_payment_title')}
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 20 }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-surface w-full main-900:max-w-md rounded-3xl shadow-2xl relative z-10 overflow-y-auto max-h-[90vh] text-start border border-border"
        dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      >
        <div className="p-6 border-b border-border flex justify-between items-center bg-success/5">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-success text-white rounded-2xl">
              <CreditCard size={24} />
            </div>
            <h3 className="text-xl font-black text-content">{t('orders.complete_payment_title')}</h3>
          </div>
          <button onClick={() => setIsPaymentModalOpen(false)} aria-label={t('common.close')} className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm">
            <X size={24} className="text-content-muted" />
          </button>
        </div>
        
        <div className="p-8 space-y-6">
          <div className="bg-surface-muted p-6 rounded-3xl border border-border text-center">
            <p className="text-sm font-bold text-content-muted uppercase mb-1">{t('orders.remaining_amount')}</p>
            <p className="text-3xl font-black text-danger">{money(order.remainingAmount)}</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="settle-amount" className="text-sm font-bold text-content-muted uppercase">{t('orders.pay_amount_now')}</label>
            <NumberField
              id="settle-amount"
              kind="money"
              value={amount}
              onValueChange={(n) => setAmount(n ?? 0)}
              className="w-full bg-surface border border-border rounded-xl p-4 text-sm font-black text-content outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-content-muted uppercase">{t('orders.payment_method')}</label>
            <SettlePaymentMethods method={method} onMethod={setMethod} />
          </div>
          {method === 'split' && <SplitPaymentFields amount={amount} cash={cash} onCash={setCash} idPrefix="settle" autoFocus />}

          <button 
            onClick={handlePayment}
            disabled={isProcessing || amount <= 0}
            className="w-full bg-success text-white py-4 rounded-2xl font-black hover:bg-success/90 shadow-xl shadow-success/10 transition-all disabled:opacity-50"
          >
            {isProcessing ? t('orders.processing_payment')
              : method === 'split' && split.cash > 0 && split.network > 0 ? t('orders.split.confirm', { cash: split.cash.toFixed(2), network: split.network.toFixed(2) })
              : t('orders.confirm_payment_and_delivery')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
