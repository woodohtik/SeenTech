/**
 * The estimated profit and loss (seen-role-readings-gaps-task.md, phase 1,
 * item 6): one calculation for «الأرباح والخسائر» in the reports and the
 * month's margin on the owner's «الرئيسية». Moved from Reports.tsx
 * (avgCostByItemId, costsStats, profitLossStats); the reasons for each
 * choice are kept with it.
 */
import type { Order, PurchaseOrder } from '../../types';

export interface DateRange { start: string; end: string }

/**
 * Whether a date (YYYY-MM-DD, or a full timestamp) falls in [start, end],
 * by its day: a timestamp on the last day counts. (Compared whole, as it
 * was, "2026-12-10T08:00" > "2026-12-10" left the last day out.)
 */
export function inDateRange(date: string | null | undefined, range: DateRange): boolean {
  const day = (date || '').slice(0, 10);
  return (!range.start || day >= range.start) && (!range.end || day <= range.end);
}

/**
 * Weighted-average cost per inventory item, built from every received
 * purchase (all-time, not date-filtered -- a stable baseline cost rather
 * than one that swings with whatever happened to be purchased in the
 * selected range). This is the only real cost data the system has, so
 * COGS below is a weighted-average estimate, not a FIFO/lot-tracked one.
 */
export function averageCostByItem(purchaseOrders: PurchaseOrder[]): Map<string, number> {
  const totals = new Map<string, { cost: number; qty: number }>();
  purchaseOrders.forEach(po => {
    const poType = po.orderType || (po as any).order_type || 'purchase';
    if (poType !== 'purchase' || (po.status || 'draft') !== 'received') return;
    (po.items || []).forEach(item => {
      if (!item.itemId) return;
      const entry = totals.get(item.itemId) || { cost: 0, qty: 0 };
      entry.cost += Number(item.total || 0);
      entry.qty += Number(item.baseQuantity || item.quantity || 0);
      totals.set(item.itemId, entry);
    });
  });
  const map = new Map<string, number>();
  totals.forEach((v, itemId) => { if (v.qty > 0) map.set(itemId, v.cost / v.qty); });
  return map;
}

/**
 * Cost of goods sold from the weighted average purchase cost of what was
 * actually sold -- ready-made items by itemId/quantity, custom garments by
 * fabricId/consumedMeters -- and the operating expenses: cash payouts logged
 * against shifts (deliveries, small purchases, etc.), the only tenant-wide
 * expense ledger this system tracks outside of supplier purchases.
 */
export function costsOf(nonCancelledOrders: Order[], avgCostByItemId: ReadonlyMap<string, number>, payouts: Array<{ amount: unknown }>) {
  let cogs = 0;
  nonCancelledOrders.forEach(o => {
    (o.items || []).forEach((item: any) => {
      if (item.type === 'ready_made' && item.itemId) {
        cogs += (avgCostByItemId.get(item.itemId) || 0) * Number(item.quantity || 0);
      } else if (item.type === 'custom' && item.fabricId) {
        cogs += (avgCostByItemId.get(item.fabricId) || 0) * Number(item.consumedMeters || item.quantity || 0);
      }
    });
  });
  const operatingExpenses = payouts.reduce((sum: number, e) => sum + Number(e.amount || 0), 0);
  return { cogs, operatingExpenses };
}

export interface ProfitAndLoss {
  netSalesExclVat: number; cogs: number; grossProfit: number; grossMargin: number;
  operatingExpenses: number; netProfit: number; netMargin: number;
}

/**
 * The accrual-basis figures: sales recognised at sale (totalAmount less its
 * tax), cost matched against them. A returned order is 'cancelled' and is
 * not in nonCancelledOrders.
 */
export function profitAndLoss(nonCancelledOrders: Order[], costs: { cogs: number; operatingExpenses: number }): ProfitAndLoss {
  const totalSales = nonCancelledOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
  const totalTax = nonCancelledOrders.reduce((sum, o) => sum + (o.taxAmount || 0), 0);
  const { cogs, operatingExpenses } = costs;
  const netSalesExclVat = totalSales - totalTax;
  const grossProfit = netSalesExclVat - cogs;
  const grossMargin = netSalesExclVat > 0 ? (grossProfit / netSalesExclVat) * 100 : 0;
  const netProfit = netSalesExclVat - cogs - operatingExpenses;
  const netMargin = netSalesExclVat > 0 ? (netProfit / netSalesExclVat) * 100 : 0;
  return { netSalesExclVat, cogs, grossProfit, grossMargin, operatingExpenses, netProfit, netMargin };
}

/**
 * The reports' «الأرباح والخسائر» for a period, as the reports page counts it
 * with only the dates chosen (test data left out, its default): the owner's
 * month on «الرئيسية».
 */
export function profitForRange(data: { orders: Order[]; purchaseOrders: PurchaseOrder[]; shiftPayouts: Array<{ amount: unknown; occurred_at?: string | null }> }, range: DateRange): ProfitAndLoss {
  const orders = data.orders.filter(o => !(o.isTest || (o as any).is_test) && inDateRange(o.orderDate, range) && o.status !== 'cancelled');
  const payouts = data.shiftPayouts.filter(e => inDateRange(e.occurred_at, range));
  return profitAndLoss(orders, costsOf(orders, averageCostByItem(data.purchaseOrders), payouts));
}
