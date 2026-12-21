import * as XLSX from 'xlsx';
import type { TFunction } from 'i18next';
import type { Order } from '../../types';
import type { WorkflowStage } from '../../types/expansion';
import { localeOf } from '../../lib/direction';
import { orderPaymentLabel } from '../../utils/paymentStatus';
import { getOrderStatusDisplay } from '../orderStatusConfig';

/**
 * «تصدير Excel» of «الطلبات»: every order the filters match, not only the page shown. Moved out of Orders.tsx
 * (seen-mobile-first-task.md): the phone's ⋯ menu exports the same.
 */
export function exportOrdersXlsx(orders: Order[], t: TFunction, lang: string, withPrices: boolean, stages: WorkflowStage[]) {
  const rows = orders.map((o) => ({
    [t('common.order')]: o.orderNumber || o.id.slice(-6).toUpperCase(),
    [t('common.customer')]: o.customerName,
    [t('common.date')]: new Date(o.orderDate).toLocaleDateString(localeOf(lang)),
    ...(withPrices ? {
      [t('common.total')]: o.totalAmount,
      [t('orders.amount_paid')]: o.paidAmount,
      [t('orders.remaining_label')]: o.remainingAmount,
    } : {}),
    [t('common.status')]: t(getOrderStatusDisplay(o.status, stages).labelKey),
    [t('orders.payment_method')]: orderPaymentLabel(o, t),
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Orders');
  XLSX.writeFile(workbook, `${t('common.orders')}_${new Date().toLocaleDateString(localeOf(lang))}.xlsx`);
}
