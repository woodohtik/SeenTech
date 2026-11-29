import type { TFunction } from 'i18next';
import type { ReportKpiItem, ReportTableSection } from '../ReportPrintDocument';
import type { Order, InventoryItem } from '../../types';
import type { ReportTab } from './reportTab';

/**
 * The data behind a report tab's PDF export, shaped for the plain document
 * layout in ReportPrintDocument (seen-split-large-files-task.md, wave C:
 * moved as it was from Reports.tsx, as a pure function). Each field is only
 * what the export reads; Reports passes its own computed values.
 */
export interface TabExportInput {
  t: TFunction;
  financialStats: {
    totalRevenue: number; totalSales: number; totalTax: number; netProfit: number; totalReturnsValue: number;
    paymentChartData: { name: string; value: unknown }[]; trendChartData: unknown[];
  };
  filteredOrders: Order[];
  orderStats: { statusChartData: { name: string; value: number; key: string }[]; delayedCount: number; avgTime: string };
  nonCancelledOrders: Order[];
  profitLossStats: { netSalesExclVat: number; cogs: number; grossProfit: number; operatingExpenses: number; netProfit: number };
  inventoryStats: { lowStockItems: InventoryItem[]; topItems: InventoryItem[] };
  customerStats: { topCustomers: { name: string; orderCount: number; totalSpent: number }[]; retentionChartData: { name: string; value: number }[] };
  staffWithPerformance: { name: string; roleName: string; totalHandled: number; completed: number; rate: number }[];
  supplierStats: {
    totalPurchases: number; totalPurchaseReturns: number; totalOutstandingBalance: number;
    supplierBreakdown: { name: string; purchases: number; returns: number; net: number }[];
  };
  vatStats: { outputVat: number; inputVat: number; netVatDue: number };
  dailyZData: any;
}

export function buildTabExport(activeTab: ReportTab, {
  t, financialStats, filteredOrders, orderStats, nonCancelledOrders, profitLossStats,
  inventoryStats, customerStats, staffWithPerformance, supplierStats, vatStats, dailyZData,
}: TabExportInput): { printKpis: ReportKpiItem[]; printTables: ReportTableSection[] } {
  let printKpis: ReportKpiItem[] = [];
  let printTables: ReportTableSection[] = [];

  if (activeTab === 'general') {
    printKpis = [
      { label: t('dashboard.total_revenue'), value: financialStats.totalRevenue, isCurrency: true },
      { label: t('dashboard.admin.total_sales'), value: financialStats.totalSales, isCurrency: true },
      { label: t('dashboard.orders_count'), value: filteredOrders.length },
      { label: t('reports.delayed_orders'), value: orderStats.delayedCount },
    ];
  } else if (activeTab === 'financial') {
    printKpis = [
      { label: t('reports.total_tax'), value: financialStats.totalTax, isCurrency: true },
      { label: t('reports.net_profit'), value: financialStats.netProfit, isCurrency: true },
      { label: t('reports.avg_order_value'), value: nonCancelledOrders.length > 0 ? financialStats.totalSales / nonCancelledOrders.length : 0, isCurrency: true },
      { label: t('reports.total_returns_value'), value: financialStats.totalReturnsValue, isCurrency: true },
    ];
    printTables = [
      {
        title: t('reports.revenue_vs_sales'),
        columns: [t('common.date'), t('common.sales'), t('reports.revenue')],
        rows: (financialStats.trendChartData as any[]).map(r => [r.date, r.sales, r.revenue]),
        currencyColumns: [1, 2],
      },
      {
        title: t('reports.sales_by_payment_method'),
        columns: [t('z_report.payment_method', 'طريقة الدفع'), t('common.amount')],
        rows: financialStats.paymentChartData.map((r: any) => [r.name, r.value]),
        currencyColumns: [1],
      },
    ];
  } else if (activeTab === 'profit_loss') {
    printKpis = [
      { label: t('reports.pl_net_sales'), value: profitLossStats.netSalesExclVat, isCurrency: true },
      { label: t('reports.pl_cogs'), value: profitLossStats.cogs, isCurrency: true },
      { label: t('reports.pl_gross_profit'), value: profitLossStats.grossProfit, isCurrency: true },
      { label: t('reports.pl_expenses'), value: profitLossStats.operatingExpenses, isCurrency: true },
      { label: t('reports.pl_net_profit'), value: profitLossStats.netProfit, isCurrency: true },
    ];
  } else if (activeTab === 'orders') {
    printKpis = [
      { label: t('reports.completion_time'), value: t('reports.days_value', { n: orderStats.avgTime }) },
      { label: t('reports.delayed_orders'), value: orderStats.delayedCount },
    ];
    printTables = [{
      title: t('reports.current_order_statuses'),
      columns: [t('common.status'), t('common.total')],
      rows: orderStats.statusChartData.map((r: any) => [r.name, r.value]),
    }];
  } else if (activeTab === 'inventory') {
    printTables = [
      {
        title: t('reports.low_stock_alerts'),
        columns: [t('inventory.item'), t('reports.current_quantity'), t('common.unit', 'الوحدة')],
        rows: inventoryStats.lowStockItems.map(i => [i.name, i.quantity, i.unit]),
      },
      {
        title: t('reports.most_available_items'),
        columns: [t('inventory.item'), t('common.quantity')],
        rows: inventoryStats.topItems.map(i => [i.name, `${i.quantity} ${i.unit}`]),
      },
    ];
  } else if (activeTab === 'staff') {
    printKpis = [
      { label: t('reports.new_customers'), value: customerStats.retentionChartData[0]?.value ?? 0 },
      { label: t('reports.returning_customers'), value: customerStats.retentionChartData[1]?.value ?? 0 },
    ];
    printTables = [
      {
        title: t('reports.staff_performance_title'),
        columns: [t('common.employee'), t('common.role'), t('staff.total_tasks'), t('staff.completed_tasks'), t('reports.completion_rate')],
        rows: staffWithPerformance.map(s => [s.name, s.roleName, s.totalHandled, s.completed, `${s.rate}%`]),
      },
      {
        title: t('reports.top_customers'),
        columns: [t('common.customer'), t('dashboard.orders_count'), t('reports.total_purchases')],
        rows: customerStats.topCustomers.map(c => [c.name, c.orderCount, c.totalSpent]),
        currencyColumns: [2],
      },
    ];
  } else if (activeTab === 'suppliers_purchases') {
    printKpis = [
      { label: t('reports.sp_total_purchases'), value: supplierStats.totalPurchases, isCurrency: true },
      { label: t('reports.sp_total_returns'), value: supplierStats.totalPurchaseReturns, isCurrency: true },
      { label: t('reports.sp_net_purchases'), value: supplierStats.totalPurchases - supplierStats.totalPurchaseReturns, isCurrency: true },
      { label: t('reports.sp_outstanding_balance'), value: supplierStats.totalOutstandingBalance, isCurrency: true },
    ];
    printTables = [{
      title: t('reports.sp_supplier_breakdown'),
      columns: [t('procurement.po_supplier', 'المورد'), t('reports.sp_total_purchases'), t('reports.sp_total_returns'), t('reports.sp_net_purchases')],
      rows: supplierStats.supplierBreakdown.map(s => [s.name, s.purchases, s.returns, s.net]),
      currencyColumns: [1, 2, 3],
    }];
  } else if (activeTab === 'vat') {
    printKpis = [
      { label: t('reports.vat_output'), value: vatStats.outputVat, isCurrency: true },
      { label: t('reports.vat_input'), value: vatStats.inputVat, isCurrency: true },
      { label: t('reports.vat_net_due'), value: Math.abs(vatStats.netVatDue), isCurrency: true },
    ];
  } else if (activeTab === 'zreports') {
    if (dailyZData) {
      const totals = dailyZData.totals;
      printKpis = [
        { label: t('z_report.gross_sales', 'إجمالي المبيعات (Gross)'), value: totals.grossSales || totals.totalSales, isCurrency: true },
        { label: t('z_report.net_sales', 'صافي المبيعات (Net)'), value: totals.totalSales, isCurrency: true },
        { label: t('z_report.excel_total_vat', 'إجمالي الضريبة'), value: totals.taxes, isCurrency: true },
        { label: t('z_report.order_count', 'عدد الفواتير'), value: totals.orderCount ?? t('z_report.data_unavailable', 'غير متوفر') },
      ];
      if (totals.productBreakdown?.length) {
        printTables = [{
          title: t('z_report.sales_details', 'تفاصيل الطلبات والمنتجات'),
          columns: [t('z_report.product_name', 'المنتج / الصنف'), t('z_report.quantity_sold', 'الكمية المباعة'), t('pos.amount', 'المبلغ')],
          rows: totals.productBreakdown.map((p: any) => [p.name, p.quantity, p.total]),
          currencyColumns: [2],
        }];
      }
    }
  }

  return { printKpis, printTables };
}
