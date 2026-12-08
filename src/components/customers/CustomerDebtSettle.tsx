import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useReducedMotion } from 'motion/react';
import { Wallet } from 'lucide-react';
import type { Customer } from '../../types';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useToast } from '../../contexts/ToastContext';
import { getFriendlyErrorMessage } from '../../lib/appErrors';
import { isRtlLang } from '../../lib/direction';
import { PriceDisplay } from '../PriceDisplay';
import DebtSettleModal from '../pos/DebtSettleModal';
import type { DebtOrderSummary } from '../pos/debtOrderSummary';
import { loadDebtOrders, payDebtOrder } from '../pos/debtSettle';
import { useShiftGate } from '../shift/useShiftGate';

/**
 * seen-remove-pos-mens-tailoring-task.md, phase 4 item 1: «تسديد كل المديونية»
 * on the customer's page, when the customer owes on more than one order. It
 * used to be on the selling screen only. The same window (pos/DebtSettleModal)
 * and the same function (pos/debtSettle, record_order_payment).
 *
 * For whoever may take a payment (payments.collect). The shift is asked for
 * before the window opens: the money goes into an open drawer.
 */
export default function CustomerDebtSettle({ tenantId, customer, onSettled, className }: {
  tenantId: string;
  customer: Customer;
  /** After any payment: the page behind re-reads what the customer owes. */
  onSettled?: () => void;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff ?? null);
  const { confirm } = useConfirm();
  const { success: toastSuccess, error: toastError } = useToast();
  const shouldReduceMotion = useReducedMotion();
  const shiftGate = useShiftGate(tenantId);
  const allowed = hasPermission('payments.collect');
  const [orders, setOrders] = useState<DebtOrderSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [payAmounts, setPayAmounts] = useState<Record<string, number>>({});
  const [settlingOrderId, setSettlingOrderId] = useState<string | null>(null);
  const [isSettlingAll, setIsSettlingAll] = useState(false);

  const read = useCallback(async () => {
    setLoading(true);
    try {
      const next = await loadDebtOrders(customer.id);
      setOrders(next);
      setPayAmounts(Object.fromEntries(next.map((o) => [o.id, o.remainingAmount])));
    } catch {
      // Unread: no button, rather than one that claims a debt it did not see.
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [customer.id]);

  useEffect(() => { if (allowed) void read(); }, [allowed, read]);

  const total = orders.reduce((sum, o) => sum + o.remainingAmount, 0);

  const openWindow = async () => {
    if ((await shiftGate.ensure()) !== 'open') return;
    setIsOpen(true);
  };

  const settleOrder = async (order: DebtOrderSummary) => {
    const amount = Math.min(Math.max(0, payAmounts[order.id] ?? order.remainingAmount), order.remainingAmount);
    if (amount <= 0) return;
    setSettlingOrderId(order.id);
    try {
      const { paidAmount, remainingAmount } = await payDebtOrder(order.id, amount, shiftGate.currentShiftId());
      setOrders((prev) => (remainingAmount <= 0
        ? prev.filter((o) => o.id !== order.id)
        : prev.map((o) => (o.id === order.id ? { ...o, paidAmount, remainingAmount } : o))));
      toastSuccess(t('pos.debt_order_settled', { order_number: order.orderNumber }));
      onSettled?.();
    } catch (err) {
      toastError(t('common.error'), getFriendlyErrorMessage(err));
    } finally {
      setSettlingOrderId(null);
    }
  };

  const settleAll = async () => {
    if (orders.length === 0) return;
    const ok = await confirm({ description: t('pos.confirm_settle_all_debt', { amount: total }) });
    if (!ok) return;
    setIsSettlingAll(true);
    try {
      const toSettle = orders;
      const shiftId = shiftGate.currentShiftId();
      const results = await Promise.allSettled(toSettle.map((order) => payDebtOrder(order.id, order.remainingAmount, shiftId)));
      const failed = results.filter((r) => r.status === 'rejected');
      const settled = results.length - failed.length;
      setOrders(toSettle.filter((_, i) => results[i].status === 'rejected'));
      if (failed.length > 0) {
        // The database's own reason when every payment was refused for it (no open shift, no permission).
        const reason = settled === 0 ? getFriendlyErrorMessage((failed[0] as PromiseRejectedResult).reason) : t('pos.debt_settle_partial_failure', { count: failed.length });
        toastError(t('common.error'), reason);
      }
      if (settled > 0) {
        if (failed.length === 0) { toastSuccess(t('pos.debt_settled_all')); setIsOpen(false); }
        onSettled?.();
      }
    } finally {
      setIsSettlingAll(false);
    }
  };

  if (!allowed) return null;
  // The windows sit on the page, not inside the customer's sheet: that one is drawn with a transform.
  const onPage = (node: React.ReactNode) => (typeof document === 'undefined' ? null : createPortal(node, document.body));
  return (
    <>
      {orders.length > 1 && (
        <button type="button" data-customer-debt-settle onClick={() => { void openWindow(); }}
          className={className ?? 'flex w-full min-h-11 items-center justify-between gap-3 rounded-2xl border border-danger/20 bg-[var(--seen-danger-bg)] px-4 py-3 text-start text-sm font-black text-danger'}>
          <span className="flex items-center gap-2"><Wallet size={18} aria-hidden="true" className="shrink-0" />{t('customers.settle_all_debt')}</span>
          <span className="font-mono"><PriceDisplay amount={total} /></span>
        </button>
      )}
      {isOpen && onPage(
        <DebtSettleModal
          shouldReduceMotion={shouldReduceMotion}
          isRtl={isRtlLang(i18n.language)}
          t={t}
          selectedCustomer={customer}
          setIsDebtModalOpen={setIsOpen}
          debtOrdersLoading={loading}
          debtOrders={orders}
          customerUnpaidBalance={total}
          handleSettleAllDebt={settleAll}
          isSettlingAllDebt={isSettlingAll}
          debtPayAmounts={payAmounts}
          setDebtPayAmounts={setPayAmounts}
          handleSettleDebtOrder={settleOrder}
          settlingOrderId={settlingOrderId}
        />,
      )}
      {onPage(shiftGate.window)}
    </>
  );
}
