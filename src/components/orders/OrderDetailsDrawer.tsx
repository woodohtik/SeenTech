import React, { useState } from 'react';
import type { TFunction, i18n } from 'i18next';
import { Info, X, Phone, CheckCircle2, CreditCard, History, User, ShoppingBag, ClipboardList, Printer, MessageSquare, FileText, Truck, Clock, SplitSquareHorizontal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Order, PaymentMethod, Staff, Tenant } from '../../types';
import type { FieldSchema, VerticalCapabilities, WorkflowStage } from '../../types/expansion';
import type { ShiftGate } from '../shift/useShiftGate';
import type { usePermissions } from '../../hooks/usePermissions';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import { useOrderImageLinks, OrderImageGallery } from './OrderImageGallery';
import { fetchTaxInvoiceForOrder, issueTaxInvoiceForOrder } from '../../services/taxInvoiceService';
import { ownMessageOr } from '../../lib/userFacingError';
import { getOpenShiftId } from '../../utils/shiftHelper';
import { applyPayment } from './orderPaymentPatch';
import { SHIFT_CASH_CHANGED_EVENT } from '../../services/tailoringOrderService';
import { analytics, AnalyticsEvent } from '../../services/analyticsService';
import { dbRefusalMessage, handleFirestoreError, OperationType } from '../../lib/appErrors';
import InvoiceViewModal from './InvoiceViewModal';
import { readOrderInvoice, type OrderInvoiceView } from './orderInvoice';
import OrderSummaryFallback from './OrderSummaryFallback';
import { cn, dateText } from '../../lib/utils';
import { isRtlLang } from '../../lib/direction';
import OrderStepper from './OrderStepper';
import { getOrderStatusDisplay } from '../orderStatusConfig';
import { SmartSelect } from '../ui/SmartSelect';
import { OrderAppointments } from './OrderAppointments';
import { DesignApproval } from './DesignApproval';
import { orderActionPermissions } from './orderActionPermissions';
import { repeatOrderLines } from '../../utils/repeatOrder';
import { MaterialsNeed } from './MaterialsNeed';
import { OrderPeople } from './OrderPeople';
import { PartialDeliveries } from './PartialDeliveries';
import { DeliveryReceipt } from './DeliveryReceipt';
import { OrderAlterations } from './OrderAlterations';
import { orderBadgeDue } from '../../utils/orderDues';
import OrderOffersRows from '../offers/OrderOffersRows';
import { OrderImageBeforeAfter } from './OrderImageBeforeAfter';
import { historyUpdaterRole } from './historyUpdaterRole';
import DateTimeDisplay from '../DateTimeDisplay';
import { historyNoteText } from './historyNoteText';
import { measurementSetFor } from '../../constants/measurementFields';
import { canSeeMeasurements } from '../../utils/measurementPrivacy';
import OrderMeasurementsSection from './OrderMeasurementsSection';
import OrderLineTailoring from './OrderLineTailoring';
import OrderItemAttributes from './OrderItemAttributes';
import OrderWorkCard, { type WorkCardMeasurement } from './OrderWorkCard';
import { OrderInvoiceNoteView } from './OrderInvoiceNoteView'; // seen-order-invoice-note-task.md
import { legacyOrderStatusFor } from '../../services/verticalService';
import { printWorkCard } from './printWorkCard';
import { NumberField } from '../ui/NumberField';
import { SplitPaymentFields } from './SplitPaymentFields';
import { recordOrderPayment } from './recordOrderPayment';
import { splitParts } from '../../utils/splitPayment';

/**
 * «تفاصيل الطلب»: moved as it was from inside Orders() (src/components/Orders.tsx), where each
 * render of the page made it a new component, closing the payment form and losing the amount
 * typed (seen-order-speed-number-fields-task.md, phase 2 item 5). What it read from the page
 * comes as props.
 */
const PAYMENT_METHODS = [
  { id: 'cash', labelKey: 'common.payment_methods.cash', icon: ShoppingBag },
  { id: 'network', labelKey: 'common.payment_methods.network', icon: CreditCard },
  { id: 'cash_on_delivery', labelKey: 'common.payment_methods.cash_on_delivery', icon: Truck },
  { id: 'partial', labelKey: 'common.payment_methods.partial', icon: Clock },
  // seen-split-payment-task.md, phase 2 (d): one payment, part cash and part network.
  { id: 'split', labelKey: 'common.payment_methods.split', icon: SplitSquareHorizontal },
];

export interface OrderDetailsDrawerProps {
  order: Order;
  tenant: Tenant | null;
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
  setIsDetailsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  orderPhone: (order: Order) => string;
  isLegacyVertical: boolean;
  canUpdateStatus: boolean;
  updateStatus: (id: string, status: string, notes?: string | undefined, deliveryRecorded?: boolean) => Promise<void>;
  statusOptions: string[];
  vertical: string;
  canEdit: boolean;
  canCreate: boolean;
  hasPermission: ReturnType<typeof usePermissions>['hasPermission'];
  openNewOrder: (customCustId?: string | undefined, lines?: Record<string, any>[] | undefined) => void;
  deliveryFor: string | null;
  setDeliveryFor: React.Dispatch<React.SetStateAction<string | null>>;
  canCollect: boolean;
  staff: Staff[];
  tv: (key: string, defaultValue?: string | undefined) => string;
  capabilities: VerticalCapabilities;
  orderMeasurements: (order: Order) => any;
  measurementUnit: MeasurementUnit;
  orderItemFields: FieldSchema[];
  workCardMeasurements: (order: Order) => WorkCardMeasurement[];
  setEditOrderId: React.Dispatch<React.SetStateAction<string | null>>;
  handlePrintOrder: (order: Order) => Promise<void>;
  sendToWhatsApp: (order: Order) => void;
  sendTrackingLink: (order: Order) => void;
}

export default function OrderDetailsDrawer({ order, tenantId, tenant, currentStaff, toastError, t, shiftGate, setOrders, setUnpaidOrders, setSelectedOrder, i18n, money, setIsDetailsOpen, orderPhone, isLegacyVertical, workflowStages, canUpdateStatus, updateStatus, statusOptions, vertical, canEdit, canCreate, hasPermission, openNewOrder, deliveryFor, setDeliveryFor, canCollect, staff, tv, capabilities, orderMeasurements, measurementUnit, orderItemFields, workCardMeasurements, setEditOrderId, handlePrintOrder, sendToWhatsApp, sendTrackingLink }: OrderDetailsDrawerProps) {
  const [isPaying, setIsPaying] = useState(false);
  // The photos as links, for the work card (ready before it is printed).
  const workCardImages = useOrderImageLinks((order as any).images);
  const [payAmount, setPayAmount] = useState(order.remainingAmount || 0);
  const [payMethod, setPayMethod] = useState<PaymentMethod | 'split'>('cash');
  const [payCash, setPayCash] = useState(0); // «نقدي + شبكة»: the cash part; the network is the rest
  const paySplit = splitParts(payAmount, payCash);
  const [isProcessing, setIsProcessing] = useState(false);
  // Same component/data the tax-invoice registry and POS's debt
  // settlement use -- the real original invoice, not a reconstruction.
  const [viewingInvoice, setViewingInvoice] = useState<OrderInvoiceView | null>(null);
  const [isLoadingInvoice, setIsLoadingInvoice] = useState(false);
  // Orders created directly here (never sold through POS's own
  // checkout) have no tax_invoices row at all -- shown instead of a
  // dead-end "not found" error.
  const [showOrderSummaryFallback, setShowOrderSummaryFallback] = useState(false);

  // As the list's «الفاتورة»: the shop's own when it has no tax, the tax invoice, else the receipt.
  const openInvoice = async (o: Order, strict = false) => {
    const result = await readOrderInvoice(o, tenantId, tenant, strict);
    if (result) setViewingInvoice(result);
    else setShowOrderSummaryFallback(true);
  };
  const handleViewInvoice = async () => {
    setIsLoadingInvoice(true);
    try {
      await openInvoice(order);
    } finally {
      setIsLoadingInvoice(false);
    }
  };

  // seen-status-fix-regressions-task.md item 7: explicit "إصدار فاتورة
  // ضريبية" action, shown only to owner/admin/manager/accountant on an
  // order that's fully paid or delivered -- same eligibility the RPC
  // itself enforces server-side. Replaces the old behavior of
  // auto-issuing on every plain view.
  const canIssueInvoice =
    !!currentStaff?.role && ['owner', 'admin', 'manager', 'accountant'].includes(currentStaff.role) &&
    (order.status === 'delivered' || (order.remainingAmount || 0) <= 0 || (order.paidAmount || 0) > 0); // any amount received (Q1)
  const [isIssuingInvoice, setIsIssuingInvoice] = useState(false);
  const handleIssueInvoice = async () => {
    setIsIssuingInvoice(true);
    try {
      const result = await issueTaxInvoiceForOrder(order.id);
      if (!result.ok) {
        toastError(t('tax_invoices.issue_failed', 'تعذّر إصدار الفاتورة'), ownMessageOr(result.error, t('errors.user.unknown.action')));
        return;
      }
      const invoice = await fetchTaxInvoiceForOrder(tenantId, order.id);
      if (invoice) {
        setShowOrderSummaryFallback(false);
        setViewingInvoice(invoice);
      }
    } finally {
      setIsIssuingInvoice(false);
    }
  };

  const handleQuickPayment = async () => {
    if (payAmount <= 0) return;
    if ((await shiftGate.ensure()) !== 'open') return; // no shift: its window first, not a refusal
    setIsProcessing(true);
    try {
      // seen-cto-code-review-2026-11-13.md C9: this used to update
      // `orders.history`/`orders.items` directly -- neither is a real
      // column; a client-only fetch interceptor silently packed them
      // into `notes` as a JSON blob instead, so this "history" was
      // never a real, queryable audit trail. record_order_payment
      // locks the order row and caps the amount at the live remaining
      // balance server-side, instead of this component computing
      // newPaidAmount from a separately-fetched snapshot with no lock
      // between the read and the write.
      const operationId = globalThis.crypto.randomUUID();
      // seen-status-fix-regressions-task.md item 5: attribute this cash to
      // the staff member's own open shift (if any) so close_shift's
      // payments-table sum actually sees it, same as POS.tsx.
      const shiftId = await getOpenShiftId(tenantId, currentStaff?.id);
      // One way: record_order_payment; cash + network: both parts in one call, or neither.
      const { data: result, parts } = await recordOrderPayment({
        operationId, orderId: order.id, amount: payAmount, method: payMethod, cash: payCash, shiftId, t: t as any,
        note: (m) => t('orders.payment_note', { amount: payAmount, method: t(`common.payment_methods.${m}`, m) }),
      });

      const newPaidAmount = Number(result.paid_amount);
      const newRemainingAmount = Number(result.remaining_amount);

      // The order's tax invoice follows its paid amount in the database
      // now (P4, OPERATIONS-08: orders_sync_invoice_paid).

      // Realtime local update -- only reached once the write above is confirmed
      const paid = (o: Order) => applyPayment(o, order.id, newPaidAmount, newRemainingAmount, parts)!;
      setOrders(prev => prev.map(paid));
      setUnpaidOrders(prev => (newRemainingAmount <= 0 ? prev.filter(o => o.id !== order.id) : prev.map(paid)));
      setSelectedOrder(prev => applyPayment(prev, order.id, newPaidAmount, newRemainingAmount, parts)); // round 4 M6: the open panel too
      window.dispatchEvent(new Event(SHIFT_CASH_CHANGED_EVENT)); // the shift's balance at the head of the screen

      // Track Payment Completed
      analytics.track(AnalyticsEvent.PAYMENT_COMPLETED, {
        order_id: order.id,
        amount_paid: payAmount,
        remaining_amount: newRemainingAmount,
        payment_method: payMethod
      });

      setIsPaying(false);
      // The invoice by itself (seen-invoice-after-delivery-payment-task.md); one that cannot be read opens from its button.
      if (hasPermission('invoices.view')) void openInvoice(paid(order), true).catch((err) => console.error('[orders] the invoice after a payment was not read:', err));
    } catch (error) {
      // ORD-07: on failure, do NOT close the payment UI or touch local
      // state as if the payment succeeded -- show the error and let the
      // merchant retry. The server's own reason when it refuses on purpose (P1.3).
      const refusal = dbRefusalMessage(error);
      if (refusal) { toastError(refusal); return; }
      handleFirestoreError(error as any, OperationType.UPDATE, 'orders');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
    {/* Bug report (2026-11-16): shown here as a separate centered popup,
        while POS's debt-settlement flow shows the exact same invoice
        inline in a left-side drawer -- same invoice content
        (TaxInvoiceDocument), now the same presentation too, instead of
        two different looks for the same document depending on which
        screen opened it. */}
    <AnimatePresence>
      {viewingInvoice && (
        <InvoiceViewModal
          view={viewingInvoice}
          onClose={() => setViewingInvoice(null)}
        />
      )}
    </AnimatePresence>
    {/* Fallback for an order with no tax_invoices row at all -- created
        directly here, never sold through POS's checkout, so there's no
        real invoice to fetch. Deliberately NOT styled like a tax
        invoice (no QR, no invoice number) to avoid implying one exists. */}
    <AnimatePresence>
      {showOrderSummaryFallback && (
        <OrderSummaryFallback
          i18n={i18n}
          t={t}
          setShowOrderSummaryFallback={setShowOrderSummaryFallback}
          order={order}
          money={money}
          canIssueInvoice={canIssueInvoice}
          isIssuingInvoice={isIssuingInvoice}
          handleIssueInvoice={handleIssueInvoice}
          toastError={toastError} taxOn={tenant?.taxSettings?.enabled !== false}
        />
      )}
    </AnimatePresence>
    <div className="fixed inset-0 z-[60] flex items-end main-900:items-center justify-center main-900:justify-end overflow-hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={() => setIsDetailsOpen(false)}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={t('orders.order_details')}
        initial={{ x: '100%', y: '100%' }}
        animate={{ x: 0, y: 0 }}
        exit={{ x: '100%', y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className={cn("outline-none bg-surface w-full main-900:max-w-lg h-[95vh] main-900:h-full shadow-2xl relative z-10 flex flex-col main-900:rounded-none rounded-t-[3rem] overflow-hidden", isRtlLang(i18n.language) ? "text-right" : "text-left")}
        dir={isRtlLang(i18n.language) ? "rtl" : "ltr"}
      >
        <div className="px-6 py-4 border-b border-border flex justify-between items-center gap-3 bg-brand/5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-3 bg-brand text-white rounded-xl shrink-0">
              <Info size={22} />
            </div>
            <div className="min-w-0">
              {/* The order number the list shows (#5), not a slice of the internal id. */}
              <h2 className="text-lg font-black text-content truncate">
                {t('orders.order_details')}{' '}
                <span className="tabular-nums">#{order.orderNumber ?? order.id.slice(-6).toUpperCase()}</span>
              </h2>
              <p className="text-sm text-content-muted font-bold truncate">{order.customerName || t('orders.unknown_customer')}</p>
            </div>
          </div>
          <button onClick={() => setIsDetailsOpen(false)} aria-label={t('common.close')} className="w-11 h-11 shrink-0 flex items-center justify-center hover:bg-surface rounded-xl transition-colors">
            <X size={22} className="text-content-muted" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Who and when, before anything else. */}
          <section className="grid grid-cols-2 gap-x-4 gap-y-3 bg-surface p-4 rounded-2xl border border-border text-sm">
            <div className="min-w-0">
              <p className="text-content-muted font-bold">{t('orders.customer_label', 'العميل')}</p>
              <p className="font-black text-content truncate">{order.customerName || t('orders.unknown_customer')}</p>
            </div>
            <div className="min-w-0">
              <p className="text-content-muted font-bold">{t('orders.phone_label', 'الجوال')}</p>
              {/* seen-merchant-trial-test-2026-11-26.md: orders.customer_phone is not written at
                  checkout -- the number lives on the customer, so read it there first. */}
              {orderPhone(order) ? (
                <a href={`tel:${orderPhone(order)}`} dir="ltr" className="inline-flex items-center gap-1.5 font-black text-brand tabular-nums hover:underline">
                  <Phone size={14} aria-hidden="true" />
                  {orderPhone(order)}
                </a>
              ) : (
                <p className="font-bold text-content-muted">—</p>
              )}
            </div>
            <div>
              <p className="text-content-muted font-bold">{t('orders.order_date_label', 'تاريخ الطلب')}</p>
              <p className="font-black text-content tabular-nums">{order.orderDate ? dateText(order.orderDate) : '—'}</p>
            </div>
            <div>
              <p className="text-content-muted font-bold">{t('orders.expected_delivery_date')}</p>
              <p className="font-black text-content tabular-nums">{order.deliveryDate ? dateText(order.deliveryDate) : '—'}</p>
            </div>
          </section>

          <OrderStepper currentStatus={order.status} stages={isLegacyVertical ? undefined : workflowStages} />

          {/* Quick Status Updater */}
          <section className="bg-surface p-5 rounded-3xl border border-border space-y-3">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 size={16} className="text-brand" />
              <h3 className="font-black text-content text-sm">{t('orders.update_status')}</h3>
            </div>
            
            {order.status === 'delivered' || !canUpdateStatus ? (
              <div className="bg-surface-muted p-3.5 rounded-2xl border border-border text-center text-sm font-bold text-content-muted">
                {order.status === 'delivered'
                  ? t('orders.order_delivered_locked')
                  : t(getOrderStatusDisplay(order.status, workflowStages).labelKey)}
              </div>
            ) : (
              <div className="space-y-2">
                <SmartSelect
                  value={order.status}
                  onChange={(v) => updateStatus(order.id, v)}
                  className="rounded-2xl p-4 text-sm"
                  options={statusOptions.map((status) => ({
                    value: status,
                    label: t(getOrderStatusDisplay(status, workflowStages).labelKey),
                  }))}
                />
              </div>
            )}
          </section>

          {/* Appointments: fittings, visits, installation (seen-open-verticals-task.md, wave 1), in every activity since round 5 M3. */}
          <OrderAppointments order={order as any} vertical={vertical} canEdit={canEdit || canCreate} customerPhone={orderPhone(order)} />
          {/* Specialty: the design approval link (seen-open-verticals-task.md, wave 3). */}
          {vertical === 'specialty_clothing' && (
            <DesignApproval order={order as any} shopName={tenant?.name || ''} customerPhone={orderPhone(order)}
              canEdit={canEdit || canCreate} canOverride={orderActionPermissions(hasPermission).designOverride} />
          )}
          {/* «كرر الطلب»: the same lines for the same customer (seen-open-verticals-task.md, wave 3). */}
          {!isLegacyVertical && canCreate && repeatOrderLines((order as any).items || []).length > 0 && (
            <button type="button" data-testid="repeat-order"
              onClick={() => { const lines = repeatOrderLines((order as any).items || []); setSelectedOrder(null); openNewOrder((order as any).customerId || (order as any).customer_id, lines); }}
              className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-border bg-surface font-bold text-content hover:border-brand">
              {t('orders.repeat_order')}
            </button>
          )}
          {/* Specialty: what the order needs before cutting (seen-open-verticals-task.md, wave 3). */}
          {vertical === 'specialty_clothing' && !['delivered', 'cancelled', 'ready'].includes(String((order as any).status)) && (
            <MaterialsNeed order={order as any} tenantId={tenantId} canBuy={orderActionPermissions(hasPermission).buyMaterials} />
          )}
          {/* Specialty: the order's people (seen-open-verticals-task.md, wave 3). */}
          {vertical === 'specialty_clothing' && (
            <OrderPeople order={order as any} canEdit={canEdit || canCreate} canDeliver={canEdit || hasPermission('orders.update_status')} />
          )}
          {/* Partial deliveries (seen-open-verticals-task.md, wave 3), in every activity since round 5 M2. */}
          <PartialDeliveries order={order as any} shopName={tenant?.name || ''} canDeliver={canEdit || hasPermission('orders.update_status')}
            openNow={deliveryFor === order.id} onDismiss={() => setDeliveryFor(null)}
            onRecorded={() => { setDeliveryFor(null); if (order.status !== 'partial_delivered') void updateStatus(order.id, workflowStages.find((st) => st.legacy_status === 'partial_delivered')?.stage_key ?? 'partial_delivered', undefined, true); }} />
          {/* Furniture: the delivery receipt the customer signs (seen-open-verticals-task.md, wave 2). */}
          {vertical === 'furniture' && <DeliveryReceipt order={order as any} tenantId={tenantId} shopName={tenant?.name || ''} canSign={canEdit || hasPermission('orders.update_status')} />}
          <OrderAlterations order={order as any} canRecord={hasPermission('orders.update_status') && currentStaff?.role !== 'tailor'} canFinishAll={hasPermission('orders.update_status') && currentStaff?.role !== 'tailor'} staffId={currentStaff?.id} />{/* phase 4, question 5 */}
          {/* Payment Status Card */}
          <section className={cn(
            "p-6 rounded-3xl border-2 transition-all",
            orderBadgeDue(order) > 0 ? "bg-danger/5 border-danger/10" : "bg-success/5 border-success/10"
          )}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-black text-content">{t('orders.payment_status')}</h3>
              {orderBadgeDue(order) > 0 ? (
                <span className="bg-danger text-white text-sm px-2 py-1 rounded-full font-bold">{t('orders.partial_balance')}</span>
              ) : (
                <span className="bg-success text-white text-sm px-2 py-1 rounded-full font-bold">{order.status === 'cancelled' ? t('common.status_cancelled') : t('orders.fully_paid')}</span>
              )}
            </div>
            <div className="space-y-2">
              <OrderOffersRows applied={(order as any).applied_offers} money={money} />
              <div className="flex justify-between text-sm">
                <span className="text-content-muted">{t('common.total')}:</span>
                <span className="font-bold text-content">{money(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-content-muted">{t('orders.amount_paid')}:</span>
                <span className="font-bold text-success">{money(order.paidAmount)}</span>
              </div>
              <div className="flex justify-between text-lg pt-2 border-t border-border/50">
                <span className="font-bold text-content">{t('orders.remaining_label')}:</span>
                <span className={cn("font-black", orderBadgeDue(order) > 0 ? "text-danger" : "text-success")}>
                  {money(orderBadgeDue(order))}
                </span>
              </div>
            </div>

            {orderBadgeDue(order) > 0 && !isPaying && canCollect && (
              <button 
                onClick={() => setIsPaying(true)}
                className="w-full mt-4 bg-brand text-white py-3 rounded-2xl font-bold hover:bg-brand/90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-brand/10"
              >
                <CreditCard size={18} />
                {t('orders.pay_remaining')}
              </button>
            )}

            {isPaying && (
              <div className="mt-4 p-4 bg-surface rounded-2xl border border-danger/20 space-y-4 animate-in fade-in slide-in-from-top-2">
                <div className="space-y-1">
                  <label className="text-sm font-black text-content-muted uppercase">{t('orders.pay_amount_now')}</label>
                  <NumberField
                    kind="money"
                    value={payAmount}
                    onValueChange={(n) => setPayAmount(n ?? 0)}
                    className="w-full bg-surface border border-border rounded-xl p-4 text-sm font-black text-content outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">{/* Money in hand: cash, network or both, never «دفع جزئي» (seen-order-invoice-partial-payment-task.md, Q2). */}
                  {PAYMENT_METHODS.filter(m => m.id === 'cash' || m.id === 'network' || m.id === 'split').map(m => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={payMethod === m.id}
                      onClick={() => setPayMethod(m.id as PaymentMethod | 'split')}
                      className={cn(
                        "p-2 rounded-xl border text-sm font-bold flex flex-col items-center gap-1 transition-all",
                        payMethod === m.id ? "bg-brand border-brand text-white shadow-md" : "bg-surface border-border text-content-muted hover:bg-surface-muted"
                      )}
                    >
                      <m.icon size={16} />
                      {t(m.labelKey)}
                    </button>
                  ))}
                </div>
                {payMethod === 'split' && <SplitPaymentFields amount={payAmount} cash={payCash} onCash={setPayCash} idPrefix="quick-pay" autoFocus />}
                <div className="flex gap-2">
                  <button 
                    onClick={handleQuickPayment}
                    disabled={isProcessing || payAmount <= 0}
                    className="flex-1 bg-brand text-white py-3 rounded-xl font-bold text-sm hover:bg-brand/90 disabled:opacity-50"
                  >
                    {isProcessing ? t('orders.processing')
                      : payMethod === 'split' && paySplit.cash > 0 && paySplit.network > 0 ? t('orders.split.confirm', { cash: paySplit.cash.toFixed(2), network: paySplit.network.toFixed(2) })
                      : t('orders.confirm_payment')}
                  </button>
                  <button 
                    onClick={() => setIsPaying(false)}
                    className="px-4 py-3 text-content-muted font-bold text-sm hover:bg-surface-muted rounded-xl"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* The order's photos (seen-order-images-upload-task.md, phase 4). */}
          {Array.isArray((order as any).images) && (order as any).images.length > 0 && (
            <section className="bg-surface p-5 rounded-3xl border border-border space-y-3">
              <h3 className="font-black text-content text-sm">{t('orders.illustration_images')}</h3>
              <OrderImageGallery images={(order as any).images} />
              {/* Furniture: each photo «قبل» or «بعد» (seen-open-verticals-task.md, wave 2). */}
              {vertical === 'furniture' && (
                <OrderImageBeforeAfter orderId={order.id} images={(order as any).images} tags={(order as any).image_tags ?? (order as any).imageTags} canEdit={canEdit || canCreate} />
              )}
            </section>
          )}

          {/* Status Timeline */}
          <section className="space-y-4">
            <h3 className="text-sm font-black text-content-muted uppercase flex items-center gap-2">
              <History size={14} />
              {t('orders.status_history')}
            </h3>
            <div className="space-y-4 relative before:absolute before:start-4 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
              {order.history?.slice().reverse().map((h, idx) => {
                const updater = staff.find(s => s.id === h.updatedByUid);
                const isOwner = tenant && (tenant.id === h.updatedByUid || tenant.ownerEmail === h.updatedBy);
                let updaterName = h.updatedBy;
                let updaterRole = '';

                if (updater) {
                  updaterName = updater.name;
                  updaterRole = historyUpdaterRole(updater.role, t, tv);
                } else if (isOwner) {
                  updaterName = tenant.name;
                  updaterRole = t('permissions.roles.owner.name');
                }

                return (
                  <div key={h.updatedAt + h.status + idx} className="relative ps-10">
                    <div className={cn(
                      "absolute start-2 top-1 w-4 h-4 rounded-full border-4 border-surface shadow-sm z-10",
                      idx === 0 ? "bg-brand animate-pulse" : "bg-content-muted/30"
                    )} />
                    <div className="bg-surface-muted p-4 rounded-2xl border border-border">
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex flex-col">
                          <span className={cn("text-sm font-bold", getOrderStatusDisplay(h.status, workflowStages).color)}>
                            {t(getOrderStatusDisplay(h.status, workflowStages).labelKey)}
                          </span>
                          <div className="flex items-center gap-1.5 mt-1">
                            <div className="w-5 h-5 rounded-full bg-surface flex items-center justify-center border border-border">
                              <User size={10} className="text-content-muted" />
                            </div>
                            <span className="text-sm text-content-muted font-bold">
                              {updaterName}
                              {updaterRole && <span className="text-content-muted font-medium ms-1">({updaterRole})</span>}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end">
                          <DateTimeDisplay date={h.updatedAt} showTime={true} size="xs" />
                        </div>
                      </div>
                      <p className="text-sm text-content-muted bg-surface/50 p-2 rounded-lg border border-border">{historyNoteText(h.notes, h.status, t, (st) => t(getOrderStatusDisplay(st, workflowStages).labelKey))}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Customer Measurements -- only for an activity that takes them (Phase 4). */}
          {measurementSetFor(capabilities.body_measurements).length > 0 && canSeeMeasurements(capabilities.body_measurements, hasPermission) && orderMeasurements(order) && (
            <OrderMeasurementsSection
              t={t}
              orderMeasurements={orderMeasurements}
              order={order}
              capabilities={capabilities}
              measurementUnit={measurementUnit}
            />
          )}

          {/* Items */}
          <section className="space-y-4">
            <h3 className="text-sm font-black text-content-muted uppercase flex items-center gap-2">
              <ShoppingBag size={14} />
              {t('orders.items')}
            </h3>
            <div className="space-y-3">
              {order.items.map((item: any, idx: number) => (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  key={item.garmentType + item.fabric + idx} 
                  className="bg-brand/5 p-5 rounded-2xl border border-brand/10 space-y-3 relative overflow-hidden group"
                >
                  <div className="absolute top-0 right-0 w-16 h-16 bg-brand/5 rounded-bl-[2rem] -z-0 translate-x-4 -translate-y-4 transition-transform group-hover:translate-x-0 group-hover:translate-y-0" />
                  
                  <div className="flex justify-between items-center relative z-10">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand text-white flex items-center justify-center font-black text-sm">
                        {idx + 1}
                      </div>
                      <p className="font-black text-content text-sm">{item.garmentType}</p>
                    </div>
                    <span className="text-sm font-black bg-white text-brand px-3 py-1 rounded-full shadow-sm border border-brand/10">x{item.quantity}</span>
                  </div>
                  {/* Fabric / additions / embroidery: the tailoring block, hidden
                      for a vertical that uses no fabric (Phase 3). */}
                  {capabilities.fabric_consumption && (
                  <OrderLineTailoring
                    t={t}
                    item={item}
                  />
                  )}
                  {/* The vertical's own specs of the line (wood type, dimensions,
                      logo placement...) -- saved by the order form, shown here
                      since Phase 3 of seen-verticals-readiness-task.md. */}
                  <OrderItemAttributes attributes={item.attributes} fields={orderItemFields} className="relative z-10" />
                </motion.div>
              ))}
            </div>
          </section>
          <OrderInvoiceNoteView note={(order as any).invoiceNote} />
        </div>

        {/* The workshop's work card (Phase 3 of seen-verticals-readiness-task.md):
            rendered hidden, printed as a copy. For a vertical with its own
            line specs, and for a men's tailoring order with measurements
            (they and the tailor's notes go to the workshop on it). */}
        {(!isLegacyVertical || ((order as any).kind === 'tailoring' && workCardMeasurements(order).length > 0)) && (
          <div className="hidden" aria-hidden="true">
            <OrderWorkCard
              order={order as any}
              shopName={tenant?.name || ''}
              fields={orderItemFields}
              stages={workflowStages}
              showFabric={capabilities.fabric_consumption}
              measurements={workCardMeasurements(order)}
              images={workCardImages}
            />
          </div>
        )}

        {/* Two rows of 48px buttons at most, so the details keep the room. */}
        <div className="px-4 py-3 bg-surface-muted border-t border-border grid grid-cols-2 gap-2">
          {canEdit && (order as any).kind === 'tailoring' && !['delivered', 'cancelled'].includes(legacyOrderStatusFor(order.status, workflowStages)) && (
            <button
              onClick={() => setEditOrderId(order.id)}
              className="col-span-2 min-h-12 flex items-center justify-center gap-2 bg-surface text-content rounded-xl font-bold border border-border hover:bg-surface-muted transition-all text-sm"
            >
              <span>{t('orders.edit_order')}</span>
            </button>
          )}
          {(!isLegacyVertical || ((order as any).kind === 'tailoring' && workCardMeasurements(order).length > 0)) && (
            <button
              onClick={() => void printWorkCard(order, t, toastError)}
              className="col-span-2 min-h-12 flex items-center justify-center gap-2 bg-surface text-content rounded-xl font-bold border border-border hover:bg-surface-muted transition-all text-sm"
            >
              <ClipboardList size={18} />
              <span>{t('orders.print_work_card', 'طباعة بطاقة العمل')}</span>
            </button>
          )}
          <button
            onClick={() => {
              setIsDetailsOpen(false);
              void handlePrintOrder(order);
            }}
            className="min-h-12 flex items-center justify-center gap-2 bg-surface text-content rounded-xl font-bold border border-border hover:bg-surface-muted transition-all text-sm"
          >
            <Printer size={18} />
            <span>{t('orders.print')}</span>
          </button>
          <button
            onClick={() => sendToWhatsApp(order)}
            className="min-h-12 flex items-center justify-center gap-2 bg-success text-white rounded-xl font-bold hover:bg-success/90 transition-all text-sm"
          >
            <MessageSquare size={18} />
            <span>{t('orders.whatsapp')}</span>
          </button>
          <button
            onClick={handleViewInvoice}
            disabled={isLoadingInvoice}
            className={cn(
              "min-h-12 flex items-center justify-center gap-2 bg-brand/10 text-brand rounded-xl font-bold border border-brand/20 hover:bg-brand/15 transition-all text-sm disabled:opacity-50",
              !order.trackingToken && "col-span-2"
            )}
          >
            <FileText size={18} />
            <span>{isLoadingInvoice ? t('common.loading') : t('tax_invoices.view_invoice')}</span>
          </button>
          {order.trackingToken && (
            <button
              onClick={() => sendTrackingLink(order)}
              className="min-h-12 flex items-center justify-center gap-2 bg-brand/10 text-brand rounded-xl font-bold border border-brand/20 hover:bg-brand/15 transition-all text-sm"
            >
              <Truck size={18} />
              <span>{t('orders.send_tracking_link')}</span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
    </>
  );
}
