import i18n from 'i18next';
import { supabase } from '../lib/supabase/client';
import { isNetworkFailure, enqueueTailoringOrder, SALE_TIMEOUT_MS } from '../lib/offline/outbox';
import { checkConnectivityNow } from '../lib/offline/connectivity';
import { notifyNewOrderForStaff } from '../utils/orderNotify';
import { analytics, AnalyticsEvent } from './analyticsService';
import { checkStockAvailability } from './inventoryService';
import type { OrderHistory } from '../types';
import { lineToServerItem, type TailoringTotals } from '../utils/tailoringOrder';
import { notificationRecord } from '../utils/notificationText';
import type { PaymentPart } from '../utils/splitPayment';
import { celebrate } from '../components/celebrate/celebrate';

/**
 * The one save path for a tailoring order. Every entry point (Orders, the
 * customer buttons, POS) goes through the shared form and ends here, and from
 * here in one call to create_tailoring_order: the server writes the order, its
 * lines and its history together, computes the totals and tax itself, and
 * allocates the order number. Nothing here inserts into `orders` directly.
 */

/** Fired on window when a payment is recorded on the open shift. */
export const SHIFT_CASH_CHANGED_EVENT = 'shift_cash_changed';

export interface TailoringOrderLine {
  garmentType: string;
  /** Fabric name as shown on the order; 'custom' for the customer's own cloth. */
  fabric: string;
  fabricId?: string;
  /** Whole pieces. */
  quantity: number;
  /** Price of one piece. */
  price: number;
  /** Total fabric for the line in meters; 0 for external cloth or when unknown. */
  consumedMeters: number;
  [extra: string]: unknown;
}

export interface CreateTailoringOrderInput {
  /**
   * Generated once per form session. It is the order's id and the server's
   * idempotency key, so a second click or a retried save returns the same order.
   */
  orderId: string;
  tenantId: string;
  staff: { id?: string; name?: string; branchId?: string } | null;
  authUserId?: string;
  customer: { id: string; name: string; measurements?: unknown } | null;
  inventoryStrategy: 'centralized' | 'decentralized';
  /** First workflow stage of the shop's activity. */
  statusKey: string;
  /** The same stage in the fixed order_status enum. */
  legacyStatus: string;
  items: TailoringOrderLine[];
  /** The browser's own figures: shown while offline only. The server recomputes them. */
  totals: TailoringTotals;
  paidAmount: number;
  paymentMethod: string;
  /** The deposit in parts, cash + network (seen-split-payment-task.md); they add up to paidAmount. Absent: one way. */
  paymentParts?: PaymentPart[];
  discountAmount: number;
  /** Offers taken off with «بدون عرض» (seen-promotional-offers-task.md, question 5). */
  excludedOffers?: string[];
  deliveryDate: string;
  /** The occasion's date, YYYY-MM-DD (seen-open-verticals-task.md, wave 1). */
  occasionDate?: string;
  isUrgent?: boolean;
  assignedTailorId?: string;
  notes?: string;
  /** The customer's note on this order's invoice (seen-order-invoice-note-task.md); the server trims it, 200 at most. */
  invoiceNote?: string;
  images?: string[];
  isTest?: boolean;
  /** The customer's measurements are waiting in the offline queue: the order goes behind them, not ahead to the server. */
  queueOnly?: boolean;
  /** Asked when the shop is short of a fabric; false cancels the save. */
  confirmShortage: (missingFabrics: string[]) => Promise<boolean>;
}

export type CreateTailoringOrderResult =
  | { status: 'cancelled' }
  | {
      status: 'created' | 'queued';
      order: Record<string, any>;
      /** A deposit was entered but there was no open shift to take it; the order is saved without it. */
      depositSkipped: boolean;
    };

/**
 * «seen-order:<step>» performance marks (seen-full-live-test-2026-12-13-task.md, س1): the press of «تأكيد وإنشاء الطلب»,
 * the stock checked, the order created, and «تم حفظ الطلب» with its invoice -- read on staging to time a save.
 */
export function markOrderSave(step: 'start' | 'checked' | 'created' | 'invoice_shown'): void {
  try { performance.mark(`seen-order:${step}`); } catch { /* no performance API: nothing to time */ }
}

const QUEUE_ONLY = new Error('queue only');

export async function createTailoringOrder(input: CreateTailoringOrderInput): Promise<CreateTailoringOrderResult> {
  const { tenantId, staff, customer } = input;
  const paidAmount = Math.max(0, Number(input.paidAmount) || 0);
  const createdNote = i18n.t('orders.order_created_note');

  // Availability is advisory: it warns and lets the staff member decide. It is
  // itself a network call that reports its own failures as "not found", so a
  // fresh ping before the warning keeps an offline save from showing a false shortage.
  // The ping comes only when something is short (seen-full-live-test-2026-12-13-task.md, س1): before every save,
  // it held the save on staging for about 2 seconds.
  const { available, missingItems } = await checkStockAvailability(input.items, staff?.branchId || '', tenantId, input.inventoryStrategy)
    .catch(() => ({ available: true, missingItems: [] as string[] }));
  if (!available && await checkConnectivityNow()) {
    if (!(await input.confirmShortage(missingItems))) {
      return { status: 'cancelled' };
    }
  }

  markOrderSave('checked');
  const depositNote = i18n.t('orders.deposit_note', 'عربون عند إنشاء الطلب');
  // A deposit in parts: each part its own payment and its own history line (record_order_payment_split).
  const parts = input.paymentParts && input.paymentParts.length > 1 && paidAmount > 0
    ? { payment_parts: input.paymentParts.map((p) => ({ ...p, note: i18n.t('orders.split.part_note', { note: depositNote, method: i18n.t(`common.payment_methods.${p.method}`), amount: p.amount.toFixed(2) }) })) }
    : {};
  const payload = {
    p_operation_id: input.orderId,
    p_order: {
      customer_id: customer?.id || '',
      delivery_date: input.deliveryDate ? new Date(input.deliveryDate).toISOString() : new Date().toISOString(),
      assigned_tailor_id: input.assignedTailorId || '',
      occasion_date: input.occasionDate || '',
      is_urgent: !!input.isUrgent,
      notes: input.notes || '',
      invoice_note: input.invoiceNote || '',
      images: input.images || [],
      is_test: !!input.isTest,
      status: input.legacyStatus,
      status_key: input.statusKey,
      payment_method: input.paymentMethod || 'cash',
      paid_amount: paidAmount,
      discount_amount: Math.max(0, Number(input.discountAmount) || 0),
      excluded_offers: input.excludedOffers ?? [],
      history_note: createdNote,
      deposit_note: depositNote,
      ...parts,
    },
    p_items: input.items.map(lineToServerItem),
  };

  // What the order screens read alongside the row itself.
  const initialHistory: OrderHistory = {
    status: input.statusKey as OrderHistory['status'],
    updatedAt: new Date().toISOString(),
    updatedBy: staff?.name || i18n.t('common.owner'),
    updatedByUid: staff?.id || input.authUserId,
    notes: createdNote,
  };
  const lines = input.items.map((item) => ({ type: 'custom', ...item }));

  let queuedOffline = false;
  let depositSkipped = false;
  let order: Record<string, any>;

  try {
    if (input.queueOnly) throw QUEUE_ONLY;
    // P3.3 / RELIABILITY-10: 15 seconds, then it is offline (the operation id makes the replay safe).
    const { data, error, status } = await supabase.rpc('create_tailoring_order', payload).abortSignal(AbortSignal.timeout(SALE_TIMEOUT_MS));
    if (error) throw Object.assign(error, { status });
    markOrderSave('created');
    depositSkipped = Boolean(data?.deposit_skipped);
    // A deposit just landed on the open shift. The till figure in the sales
    // header listens for this; it cannot rely on a realtime event for it.
    if (paidAmount > 0 && !depositSkipped && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(SHIFT_CASH_CHANGED_EVENT));
    }
    order = { ...(data?.order || {}), kind: 'tailoring', items: lines, history: [initialHistory] };
  } catch (rpcErr) {
    if (rpcErr !== QUEUE_ONLY && !isNetworkFailure(rpcErr)) throw rpcErr;
    await enqueueTailoringOrder(input.orderId, payload);
    queuedOffline = true;
    // A local stand-in until the queue syncs: no order number yet, and the
    // browser's totals in place of the server's.
    order = {
      id: input.orderId,
      tenant_id: tenantId,
      kind: 'tailoring',
      customer_id: customer?.id || null,
      customer_name: customer?.name || i18n.t('orders.unknown_customer'),
      status: input.legacyStatus,
      status_key: input.statusKey,
      payment_method: payload.p_order.payment_method,
      total_amount: input.totals.total,
      tax_amount: input.totals.vat,
      tax_rate: input.totals.taxRate,
      discount_amount: input.totals.discount,
      offer_discount_amount: input.totals.offerDiscount,
      paid_amount: paidAmount,
      remaining_amount: Math.round((input.totals.total - paidAmount) * 100) / 100,
      order_date: new Date().toISOString(),
      delivery_date: payload.p_order.delivery_date,
      notes: payload.p_order.notes, invoice_note: payload.p_order.invoice_note || null,
      images: payload.p_order.images,
      assigned_tailor_id: input.assignedTailorId || null,
      is_test: payload.p_order.is_test,
      items: lines,
      history: [initialHistory],
    };
  }

  if (!queuedOffline) {
    void notifyNewOrderForStaff(order.id);
    // «مبروك» once the server has it (seen-first-time-celebrations-task.md); a queued one, when it syncs.
    void celebrate(['first_order', 'orders_10', 'orders_100', ...(paidAmount > 0 && !depositSkipped ? ['first_payment' as const] : [])], { orderId: order.id });
    // Not waited on (س1): the order is saved; the bell's note follows.
    void (async () => { try {
      await supabase.from('notifications').insert({
        tenant_id: tenantId,
        ...notificationRecord('new_order', { number: order.order_number || '', customer: order.customer_name || '', amount: order.total_amount || 0 }, i18n.t.bind(i18n), { order_id: order.id }),
        type: 'order',
        status: 'unread',
        created_at: new Date().toISOString(),
      });
    } catch (notifErr) {
      console.warn('Failed to insert order notification:', notifErr);
    } })();
  }

  analytics.track(AnalyticsEvent.ORDER_CREATED, {
    order_id: order.id,
    customer_id: customer?.id,
    total_amount: order.total_amount,
    items_count: input.items.length,
    payment_method: payload.p_order.payment_method,
  });
  if (customer?.measurements) {
    analytics.track(AnalyticsEvent.MEASUREMENTS_ADDED, {
      order_id: order.id,
      customer_id: customer.id,
      measurements: customer.measurements,
    });
  }

  return { status: queuedOffline ? 'queued' : 'created', order, depositSkipped };
}
