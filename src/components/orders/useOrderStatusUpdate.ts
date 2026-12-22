import { useState } from 'react';
import type { Order, OrderHistory } from '../../types';
import type { PermissionKey } from '../../shared/permissionKeys';
import { supabase } from '../../lib/supabase/client';
import { handleFirestoreError, OperationType, dbRefusalMessage } from '../../lib/appErrors';
import { missingMeasurementsNote } from '../../utils/cuttingMeasurements';
import { cuttingFabricLines, isFabricDeductionDue, isFabricReviewOffered, type CuttingFabricLine } from '../../utils/tailoringOrder';
import type { CuttingComponentsValue } from '../cutting/CuttingComponentsSection';
import { defaultComponentsFor, garmentTypesOf, isComponentsDue } from '../../utils/garmentComponents';
import { saveGarmentComponentDefaults } from '../../services/garmentComponentsService';
import { analytics, AnalyticsEvent } from '../../services/analyticsService';
import { isBackwardMove } from '../../utils/stageMoves';
import { encodeOrderRow } from '../../utils/orderHistoryHelper';
import { notifyOrderStatusChange } from '../../utils/orderNotify';
import { getOrderStatusDisplay } from '../orderStatusConfig';
import { legacyOrderStatusFor } from '../../services/verticalService';
import { celebrate } from '../celebrate/celebrate';

/*
 * seen-split-large-files-task.md, wave D: an order's stage moves, moved out
 * of Orders.tsx as they were -- updateStatus, performStatusUpdate,
 * continueWithShortage, confirmDelivery, and the short-cloth window's state.
 * Orders still owns everything else; it hands it in each render.
 * Pinned by useOrderStatusUpdate.test.tsx and golden path 05.
 */

type Setter<T> = (v: T | ((prev: T) => T)) => void;

export interface OrderStatusUpdateDeps {
  tenantId: string;
  orders: Order[];
  pendingStatusUpdate: { id: string; status: string } | null;
  canUpdateStatus: boolean;
  canCollect: boolean;
  workflowStages: any[];
  isLegacyVertical: boolean;
  capabilities: { body_measurements?: any };
  garmentComponents: { defaults: any[]; reload: () => unknown };
  currentStaff: { id?: string; name?: string } | null | undefined;
  currentAuthUser: { id?: string } | null | undefined;
  router: { refresh: () => void };
  t: any;
  toastError: (...args: any[]) => void;
  toastSuccess: (...args: any[]) => void;
  toastWarning: (...args: any[]) => void;
  confirm: (opts: any) => Promise<boolean>;
  hasPermission: (permission: PermissionKey) => boolean;
  startCancel: (order: Order) => void;
  /** The invoice by itself after «تأكيد التسليم» (seen-invoice-after-delivery-payment-task.md). */
  showInvoiceAfter: (order: Order) => unknown;
  fetchOrders: () => unknown;
  orderMeasurements: (order: Order) => any;
  orderPhone: (order: Order) => string;
  setOpenStatusDropdownId: (v: string | null) => void;
  setSelectedOrder: Setter<Order | null>;
  setIsDetailsOpen: (v: boolean) => void;
  setDeliveryFor: (v: string | null) => void;
  setPendingStatusUpdate: (v: { id: string; status: string } | null) => void;
  setIsPaymentModalOpen: (v: boolean) => void;
  setIsConfirmDeliveryOpen: (v: boolean) => void;
  setCuttingPrompt: (v: any) => void;
  setOrders: Setter<Order[]>;
  setUnpaidOrders: Setter<Order[]>;
  setReadyPrompt: (v: any) => void;
}

export function useOrderStatusUpdate({
  tenantId,
  orders,
  pendingStatusUpdate,
  canUpdateStatus,
  canCollect,
  workflowStages,
  isLegacyVertical,
  capabilities,
  garmentComponents,
  currentStaff,
  currentAuthUser,
  router,
  t,
  toastError,
  toastSuccess,
  toastWarning,
  confirm,
  hasPermission,
  startCancel,
  showInvoiceAfter,
  fetchOrders,
  orderMeasurements,
  orderPhone,
  setOpenStatusDropdownId,
  setSelectedOrder,
  setIsDetailsOpen,
  setDeliveryFor,
  setPendingStatusUpdate,
  setIsPaymentModalOpen,
  setIsConfirmDeliveryOpen,
  setCuttingPrompt,
  setOrders,
  setUnpaidOrders,
  setReadyPrompt,
}: OrderStatusUpdateDeps) {
  const updateStatus = async (id: string, status: string, notes?: string, deliveryRecorded = false) => {
    setOpenStatusDropdownId(null);
    const order = orders.find(o => o.id === id);
    if (!order) return;
    if (!canUpdateStatus) {
      toastError(t('orders.no_status_permission', 'لا تملك صلاحية تغيير حالة الطلب'));
      return;
    }

    // Prevent any changes if order is already delivered (locked)
    if (order.status === 'delivered') {
      toastError(t('orders.cannot_edit_delivered'));
      return;
    }

    // Round 5 M2: «تسليم جزئي» records which pieces went (PartialDeliveries), then the status follows.
    if (legacyOrderStatusFor(status, workflowStages) === 'partial_delivered' && !deliveryRecorded) {
      setSelectedOrder(order); setIsDetailsOpen(true); setDeliveryFor(order.id);
      return;
    }

    // Cancelling is never one tap: it is confirmed, with a reason, and any
    // money paid is given back from a shift (P1.4, OPERATIONS-03).
    if (legacyOrderStatusFor(status, workflowStages) === 'cancelled') {
      startCancel(order);
      return;
    }

    // Back to an earlier stage: asked first (seen-merchant-trial-test-2026-11-26.md, phase 3 item 6).
    if (isBackwardMove(order.status, status, isLegacyVertical ? [] : workflowStages)) {
      const ok = await confirm(t('orders.move_back_confirm', {
        from: t(getOrderStatusDisplay(order.status, workflowStages).labelKey),
        to: t(getOrderStatusDisplay(status, workflowStages).labelKey),
      }));
      if (!ok) return;
    }

    // Prevent delivery if there's a remaining balance
    if (status === 'delivered') {
      const remaining = Number(order.remainingAmount || 0);
      if (remaining > 0) {
        // Settling it first needs payments.collect; the payment window says why itself (round 4 T3).
        if (!canCollect) { toastError(t('orders.cannot_deliver_unpaid')); return; }
        setPendingStatusUpdate({ id, status });
        setSelectedOrder(order);
        setIsPaymentModalOpen(true);
        return;
      } else {
        // If balance is 0, show confirmation modal
        setPendingStatusUpdate({ id, status });
        setIsConfirmDeliveryOpen(true);
        return;
      }
    }

    // M7 (seen-full-live-audit-2026-12-02-task.md): cutting with measurements missing is warned about by name, not refused.
    if (legacyOrderStatusFor(status, workflowStages) === 'cutting' && legacyOrderStatusFor(order.status, workflowStages) !== 'cutting' && (order as any).kind !== 'pos_sale') {
      const note = missingMeasurementsNote(orderMeasurements(order), capabilities.body_measurements, t as any);
      if (note && !(await confirm({ title: t('orders.cutting_no_measurements_title'), description: note, confirmLabel: t('orders.continue_anyway') }))) return;
    }

    // The move that first takes the order to cutting (or past it) deducts its
    // fabric. Show the quantities first; the deduction runs on the server with
    // the status change once they are confirmed.
    const fabricLines = cuttingFabricLines(order.items);
    const deductionDue = isFabricDeductionDue({
      currentStatus: legacyOrderStatusFor(order.status, workflowStages),
      targetStatus: legacyOrderStatusFor(status, workflowStages),
      fabricDeductedAt: (order as any).fabricDeductedAt,
      kind: (order as any).kind,
    });
    // The garment's components come with the first move to cutting, once.
    const componentsDue = isComponentsDue({
      currentStatus: legacyOrderStatusFor(order.status, workflowStages),
      targetStatus: legacyOrderStatusFor(status, workflowStages),
      componentsTakenAt: (order as any).componentsTakenAt,
    }) && (order as any).kind !== 'pos_sale';
    const defaultComponents = componentsDue ? defaultComponentsFor(order.items, garmentComponents.defaults) : [];
    const componentsPrompt = componentsDue ? { initial: defaultComponents, garmentTypes: garmentTypesOf(order.items) } : undefined;
    if ((deductionDue && fabricLines.length > 0) || defaultComponents.length > 0) {
      setCuttingPrompt({ id, status, notes, lines: deductionDue ? fabricLines : [], components: componentsPrompt });
      return;
    }
    // A POS thobe whose cloth was taken at the sale: the window is offered,
    // not forced -- the real figure may differ, and only the difference moves.
    const reviewOffered = isFabricReviewOffered({
      currentStatus: legacyOrderStatusFor(order.status, workflowStages),
      targetStatus: legacyOrderStatusFor(status, workflowStages),
      fabricDeductedAt: (order as any).fabricDeductedAt,
      kind: (order as any).kind,
    });
    if (reviewOffered && fabricLines.length > 0) {
      setCuttingPrompt({ id, status, notes, lines: fabricLines, optional: true });
      return;
    }

    await performStatusUpdate(order, status, notes);
  };

  const performStatusUpdate = async (order: Order, status: string, notes?: string, fabricLines?: CuttingFabricLine[], components?: CuttingComponentsValue) => {
    const id = order.id;
    let sentArgs: Record<string, unknown> | null = null;
    try {
      const historyEntry: OrderHistory = {
        status,
        updatedAt: new Date().toISOString(),
        updatedBy: currentStaff?.name || t('permissions.roles.owner.name'),
        updatedByUid: currentStaff?.id || currentAuthUser?.id,
        notes: notes || t('orders.status_change_note', { status: t(getOrderStatusDisplay(status, workflowStages).labelKey) })
      };

      const updatedHistory = [...(order.history || []), historyEntry];

      // update_order_status (20261124000000): 20261122000000 narrowed direct
      // orders UPDATE to owner/admin/manager, which silently no-op'd this
      // status change for cashier/tailor. The RPC bypasses RLS with its own
      // role check (owner/admin/manager/cashier/tailor, matching the
      // /orders route). history/items aren't real columns (see
      // orderHistoryHelper.ts) -- encodeOrderRow packs them into notes the
      // same way the fetch interceptor does for a direct table write, so
      // decodeOrderRow on read still finds them.
      const encodedNotes = encodeOrderRow({ notes: order.notes, history: updatedHistory, items: order.items || [] }).notes;
      const statusArgs = {
        p_order_id: id,
        // status_key: القيمة الفعلية الحرة لأي نشاط. status: enum قديم ثابت —
        // يبقى دوماً صالحاً عبر legacyOrderStatusFor (انظر تعليق verticalService.ts).
        p_status: legacyOrderStatusFor(status, workflowStages),
        p_status_key: status,
        p_notes: encodedNotes,
        p_op_id: globalThis.crypto.randomUUID(),
        p_history_note: historyEntry.notes
      };
      sentArgs = {
        ...statusArgs,
        p_fabric_lines: fabricLines ? fabricLines.map((line) => ({ line_key: line.lineKey, fabric_id: line.fabricId, meters: line.meters })) : null,
      };
      // With reviewed fabric lines the deduction and the status change are one
      // server transaction: short stock fails both.
      const fabricArg = fabricLines && fabricLines.length > 0
        ? fabricLines.map((line) => ({ line_key: line.lineKey, fabric_id: line.fabricId, meters: line.meters }))
        : null;
      // Components (phase 2 item 2): taken in the same server transaction.
      const { error } = components
        ? await supabase.rpc('update_order_status_with_components', {
            ...statusArgs,
            p_fabric_lines: fabricArg,
            p_components: components.components.map((c) => ({ item_id: c.itemId, quantity: c.quantity })),
          })
        : fabricArg
          ? await supabase.rpc('update_order_status_with_fabric', { ...statusArgs, p_fabric_lines: fabricArg })
          : await supabase.rpc('update_order_status', statusArgs);

      if (error) throw error;
      if (statusArgs.p_status === 'delivered') void celebrate('first_delivery'); // seen-first-time-celebrations-task.md

      if (components?.saveAsDefault) {
        const types = garmentTypesOf(order.items);
        if (types.length === 1) {
          const pieces = (order.items || []).filter((it: any) => String(it?.garmentType || it?.name || '').trim() === types[0])
            .reduce((n: number, it: any) => n + Math.max(1, Number(it?.quantity) || 1), 0);
          await saveGarmentComponentDefaults(tenantId, types[0], components.components, pieces)
            .then(() => garmentComponents.reload())
            .catch(() => toastWarning(t('orders.cutting_components_default_not_saved')));
        }
      }

      // Realtime local update
      const patch = (o: Order) => o.id === id
        ? {
            ...o, status, history: updatedHistory,
            ...(components && components.components.length > 0 ? { componentsTakenAt: new Date().toISOString() } : {}),
            ...(fabricLines && fabricLines.length > 0 ? {
              // Mirrors the server: stamped only when something was deducted.
              ...(fabricLines.some((l) => l.meters > 0) ? { fabricDeductedAt: new Date().toISOString() } : {}),
              items: (o.items || []).map((item: any, index: number) => {
                const line = fabricLines.find((l) => l.lineKey === (item.id ? String(item.id) : `idx-${index}`));
                return line ? { ...item, consumedMeters: line.meters, ...(line.takenMeters !== undefined ? { fabricTakenMeters: line.meters } : {}) } : item;
              }),
            } : {}),
          } as Order
        : o;
      setOrders(prev => prev.map(patch));
      setUnpaidOrders(prev => prev.map(patch));
      // The open details window too: it kept showing the old stage after the
      // move (found by golden path 5, seen-merchant-trial-test-2026-11-26.md).
      setSelectedOrder(prev => (prev ? patch(prev) : prev));
      setCuttingPrompt(null);

      void notifyOrderStatusChange(id);
      router.refresh();
      toastSuccess(t('orders.status_updated_success'));
      if (legacyOrderStatusFor(status, workflowStages) === 'ready' && legacyOrderStatusFor(order.status, workflowStages) !== 'ready') {
        setReadyPrompt({
          customerName: order.customerName,
          orderNumber: (order as any).orderNumber,
          totalAmount: order.totalAmount,
          trackingToken: (order as any).trackingToken,
          phone: orderPhone(order),
        });
      }
    } catch (error) {
      // P4 (OPERATIONS-09): short fabric -- say what is short and offer a way on.
      if ((error as any)?.hint === 'component_shortage' || (error as any)?.hint === 'component_unknown') {
        toastError(String((error as any).message || ''));
        return;
      }
      if ((error as any)?.hint === 'fabric_shortage' && sentArgs) {
        setFabricShortage({ args: sentArgs, message: String((error as any).message || '') });
        setShortageReason('');
        return;
      }
      handleFirestoreError(error as any, OperationType.UPDATE, 'orders');
    }
  };

  // P4 (OPERATIONS-09): the stage move refused for short fabric.
  const [fabricShortage, setFabricShortage] = useState<{ args: Record<string, unknown>; message: string } | null>(null);
  const [shortageReason, setShortageReason] = useState('');
  const [shortageBusy, setShortageBusy] = useState(false);
  const canReconcileStock = hasPermission('inventory.reconcile');
  const continueWithShortage = async () => {
    if (!fabricShortage || shortageReason.trim().length < 3) return;
    setShortageBusy(true);
    try {
      const { error } = await supabase.rpc('continue_with_fabric_shortage', { ...fabricShortage.args, p_reason: shortageReason.trim() });
      if (error) throw error;
      setFabricShortage(null);
      setCuttingPrompt(null);
      toastSuccess(t('orders.fabric_shortage_continued'));
      void fetchOrders();
    } catch (error) {
      toastError(dbRefusalMessage(error) ?? t('orders.fabric_shortage_failed'));
    } finally {
      setShortageBusy(false);
    }
  };

  const confirmDelivery = async () => {
    if (!pendingStatusUpdate) return;
    try {
      const { id, status } = pendingStatusUpdate;
      const order = orders.find(o => o.id === id);
      if (!order) return;

      const historyEntry: OrderHistory = {
        status,
        updatedAt: new Date().toISOString(),
        updatedBy: currentStaff?.name || t('common.owner'),
        updatedByUid: currentStaff?.id || currentAuthUser?.id,
        notes: t('orders.order_delivered_closed_note')
      };

      const updatedHistory = [...(order.history || []), historyEntry];

      // update_order_status (20261124000000): same fix as updateStatus()
      // above -- this direct-UPDATE path was also silently blocked for
      // cashier/tailor by 20261122000000's role guard.
      const encodedNotes = encodeOrderRow({ notes: order.notes, history: updatedHistory, items: order.items || [] }).notes;
      const { error } = await supabase.rpc('update_order_status', {
        p_order_id: id,
        p_status: legacyOrderStatusFor(status, workflowStages),
        p_status_key: status,
        p_notes: encodedNotes,
        p_op_id: globalThis.crypto.randomUUID(),
        p_history_note: historyEntry.notes
      });

      if (error) throw error;
      void celebrate('first_delivery'); // «مبروك» the shop's first delivery (seen-first-time-celebrations-task.md)

      // Realtime local update
      const delivered = (o: Order): Order => (o.id === id ? { ...o, status, history: updatedHistory } as Order : o);
      setOrders(prev => prev.map(delivered));
      setUnpaidOrders(prev => prev.filter(o => o.id !== id));
      setSelectedOrder(prev => (prev ? delivered(prev) : prev)); // the open details window too

      // Track Order Delivered
      analytics.track(AnalyticsEvent.ORDER_DELIVERED, {
        order_id: id,
        customer_id: order.customerId,
        total_amount: order.totalAmount
      });

      void notifyOrderStatusChange(id);
      setIsConfirmDeliveryOpen(false);
      setPendingStatusUpdate(null);
      router.refresh();
      toastSuccess(t('orders.order_delivered_success'));
      void showInvoiceAfter(delivered(order)); // the order from the list: none need be open
    } catch (error) {
      handleFirestoreError(error as any, OperationType.UPDATE, 'orders');
    }
  };

  return { updateStatus, performStatusUpdate, continueWithShortage, confirmDelivery, fabricShortage, setFabricShortage, shortageReason, setShortageReason, shortageBusy, canReconcileStock };
}
