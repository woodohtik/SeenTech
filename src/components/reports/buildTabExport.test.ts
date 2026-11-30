import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { buildTabExport, type TabExportInput } from './buildTabExport';

// seen-split-large-files-task.md, wave C: the data behind each report tab's
// PDF export, out of Reports.tsx as a pure function. These pin what the
// export holds today, tab by tab.
const t = ((key: string, opt?: unknown) =>
  typeof opt === 'string' ? `${key}|${opt}` : opt && typeof opt === 'object' ? `${key}${JSON.stringify(opt)}` : key) as unknown as TFunction;

const base: TabExportInput = {
  t,
  financialStats: {
    totalRevenue: 900, totalSales: 1200, totalTax: 156.52, netProfit: 400, totalReturnsValue: 50,
    paymentChartData: [{ name: 'cash', value: 700 }, { name: 'card', value: 500 }],
    trendChartData: [{ date: '2026-11-01', sales: 300, revenue: 250 }],
  },
  filteredOrders: [{}, {}, {}] as TabExportInput['filteredOrders'],
  orderStats: { statusChartData: [{ name: 'جاهز', value: 2, key: 'ready' }], delayedCount: 1, avgTime: '3.5' },
  nonCancelledOrders: [{}, {}] as TabExportInput['nonCancelledOrders'],
  profitLossStats: { netSalesExclVat: 1043.48, cogs: 300, grossProfit: 743.48, operatingExpenses: 100, netProfit: 643.48 },
  inventoryStats: {
    lowStockItems: [{ name: 'ياباني أبيض', quantity: 2, unit: 'meter' }] as TabExportInput['inventoryStats']['lowStockItems'],
    topItems: [{ name: 'ثوب', quantity: 11, unit: 'piece' }] as TabExportInput['inventoryStats']['topItems'],
  },
  customerStats: {
    topCustomers: [{ name: 'عميل', orderCount: 4, totalSpent: 460 }],
    retentionChartData: [{ name: 'new', value: 5 }],
  },
  staffWithPerformance: [{ name: 'الخياط', roleName: 'خياط', totalHandled: 10, completed: 8, rate: 80 }],
  supplierStats: {
    totalPurchases: 1000, totalPurchaseReturns: 150, totalOutstandingBalance: 200,
    supplierBreakdown: [{ name: 'الحرير', purchases: 1000, returns: 150, net: 850 }],
  },
  vatStats: { outputVat: 156.52, inputVat: 200, netVatDue: -43.48 },
  dailyZData: null,
};

describe('buildTabExport', () => {
  it('general: four KPIs, no table', () => {
    const r = buildTabExport('general', base);
    expect(r.printKpis).toEqual([
      { label: 'dashboard.total_revenue', value: 900, isCurrency: true },
      { label: 'dashboard.admin.total_sales', value: 1200, isCurrency: true },
      { label: 'dashboard.orders_count', value: 3 },
      { label: 'reports.delayed_orders', value: 1 },
    ]);
    expect(r.printTables).toEqual([]);
  });

  it('financial: the average order value over the orders not cancelled, and the two tables', () => {
    const r = buildTabExport('financial', base);
    expect(r.printKpis[2]).toEqual({ label: 'reports.avg_order_value', value: 600, isCurrency: true });
    expect(r.printTables.map((x) => x.rows)).toEqual([[['2026-11-01', 300, 250]], [['cash', 700], ['card', 500]]]);
    expect(r.printTables.map((x) => x.currencyColumns)).toEqual([[1, 2], [1]]);
  });

  it('financial with no order: the average is 0, not a division by zero', () => {
    expect(buildTabExport('financial', { ...base, nonCancelledOrders: [] }).printKpis[2].value).toBe(0);
  });

  it('orders: the completion time in days, and the status table', () => {
    const r = buildTabExport('orders', base);
    expect(r.printKpis[0]).toEqual({ label: 'reports.completion_time', value: 'reports.days_value{"n":"3.5"}' });
    expect(r.printTables[0].rows).toEqual([['جاهز', 2]]);
  });

  it('staff: a missing returning-customers figure is 0', () => {
    const r = buildTabExport('staff', base);
    expect(r.printKpis.map((k) => k.value)).toEqual([5, 0]);
    expect(r.printTables[0].rows).toEqual([['الخياط', 'خياط', 10, 8, '80%']]);
    expect(r.printTables[1].currencyColumns).toEqual([2]);
  });

  it('inventory: the low stock and most available tables', () => {
    const r = buildTabExport('inventory', base);
    expect(r.printKpis).toEqual([]);
    expect(r.printTables.map((x) => x.rows)).toEqual([[['ياباني أبيض', 2, 'meter']], [['ثوب', '11 piece']]]);
  });

  it('suppliers: net purchases are purchases less returns', () => {
    const r = buildTabExport('suppliers_purchases', base);
    expect(r.printKpis[2].value).toBe(850);
    expect(r.printTables[0].rows).toEqual([['الحرير', 1000, 150, 850]]);
  });

  it('vat: the net due is shown as an amount (no minus sign)', () => {
    expect(buildTabExport('vat', base).printKpis[2].value).toBeCloseTo(43.48);
  });

  it('profit and loss: five KPIs', () => {
    expect(buildTabExport('profit_loss', base).printKpis.map((k) => k.value)).toEqual([1043.48, 300, 743.48, 100, 643.48]);
  });

  it('z reports: nothing before a day is loaded; then the totals, gross falling back to net', () => {
    expect(buildTabExport('zreports', base)).toEqual({ printKpis: [], printTables: [] });
    const r = buildTabExport('zreports', {
      ...base,
      dailyZData: { totals: { grossSales: 0, totalSales: 345, taxes: 45, orderCount: 3, productBreakdown: [{ name: 'ثوب', quantity: 3, total: 345 }] } },
    });
    expect(r.printKpis.map((k) => k.value)).toEqual([345, 345, 45, 3]);
    expect(r.printTables[0].rows).toEqual([['ثوب', 3, 345]]);
  });

  it('tailor commissions: its own report, nothing here', () => {
    expect(buildTabExport('tailor_commissions', base)).toEqual({ printKpis: [], printTables: [] });
  });
});
