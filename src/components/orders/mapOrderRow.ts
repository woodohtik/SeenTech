import type { Order } from '../../types';
import { decodeOrderRow } from '../../utils/orderHistoryHelper';

/**
 * An orders row as the orders page reads it. Moved as it was from
 * Orders.tsx (mapOrderData; seen-role-readings-gaps-task.md, phase 2, to make
 * room for the tailor's own list).
 */
export function mapOrderRow(o: any): Order {
  if (!o) return o;
  const decoded = decodeOrderRow(o);
  return {
    ...decoded,
    // status_key (نص حر، يعكس المرحلة الفعلية لأي نشاط) يتقدّم على status
    // (enum order_status القديم، مقيّد بتسميات الخياطة الرجالية فقط) متى
    // كان موجوداً. الطلبات القديمة السابقة لهذه الهجرة لا تملك status_key
    // بعد (NULL) فترجع لـstatus كما كانت دائماً — صفر تغيير لها.
    status: decoded.status_key || decoded.status,
    customerId: decoded.customer_id ?? decoded.customerId,
    customerName: decoded.customer_name ?? decoded.customerName,
    tenantId: decoded.tenant_id ?? decoded.tenantId,
    branchId: decoded.branch_id ?? decoded.branchId,
    shiftId: decoded.shift_id ?? decoded.shiftId,
    totalAmount: decoded.total_amount ?? decoded.totalAmount,
    paidAmount: decoded.paid_amount ?? decoded.paidAmount,
    remainingAmount: decoded.remaining_amount ?? decoded.remainingAmount,
    taxAmount: decoded.tax_amount ?? decoded.taxAmount,
    taxRate: decoded.tax_rate ?? decoded.taxRate,
    orderDate: decoded.order_date ?? decoded.orderDate,
    deliveryDate: decoded.delivery_date ?? decoded.deliveryDate,
    createdBy: decoded.created_by ?? decoded.createdBy,
    subTotalAmount: decoded.subtotal_amount ?? decoded.subTotalAmount,
    discountAmount: decoded.discount_amount ?? decoded.discountAmount,
    orderNumber: decoded.order_number ?? decoded.orderNumber,
    paymentMethod: decoded.payment_method ?? decoded.paymentMethod,
    trackingToken: decoded.tracking_token ?? decoded.trackingToken,
    invoiceNote: decoded.invoice_note ?? decoded.invoiceNote, // seen-order-invoice-note-task.md
    kind: decoded.kind,
    fabricDeductedAt: decoded.fabric_deducted_at ?? decoded.fabricDeductedAt,
    componentsTakenAt: decoded.components_taken_at ?? decoded.componentsTakenAt,
    items: Array.isArray(decoded.items) ? decoded.items : [],
    history: Array.isArray(decoded.history) ? decoded.history : []
  } as Order;
}
