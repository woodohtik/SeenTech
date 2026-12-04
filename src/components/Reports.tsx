import { countByPhase, isActiveOrder, isCompletedOrder, isDeliveredOrder } from '../utils/reportPhases';
import { finishedStageKeys, getOrderPhase } from '../utils/orderStage';
import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase/client';
import { handleError, OperationType, getFriendlyErrorMessage } from '../lib/appErrors';
import { saveLastKnown, lastKnownInitial } from '../lib/offline/lastKnownCache';
import { isNetworkFailure } from '../lib/offline/outbox';
import { Order, Customer, InventoryItem, Staff, Shift, Role, PurchaseOrder, Supplier } from '../types';
import { decodeOrderRow } from '../utils/orderHistoryHelper';
import { computeVatSummary } from '../utils/vatReport';
import { useVerticalConfig } from '../hooks/useVerticalConfig';
import { isOrdersModuleOn } from '../services/verticalService';
import { useVerticalTerms } from '../hooks/useVerticalTerms';
import { resolveTailoringTax, type TailoringTax } from '../utils/tailoringOrder';
import { readTenantRow } from '../lib/tenantRow';

interface ReportsData {
  orders: Order[];
  customers: Customer[];
  inventory: InventoryItem[];
  staff: Staff[];
  roles: Role[];
  purchaseOrders: PurchaseOrder[];
  suppliers: Supplier[];
  shiftPayouts: { amount: number; occurred_at: string; reason: string }[];
  salesReturns: { refunded_amount: number; returned_at: string; order_id?: string | null }[];
}
import { LineChart, Line } from 'recharts';
import { Download, TrendingUp, Users, ShoppingBag, DollarSign, Filter, Search, ArrowUpDown, FileSpreadsheet, FileText, ChevronRight, Package, AlertTriangle, X, Calculator, Scissors, Truck, Landmark } from 'lucide-react';
import { PriceDisplay } from './PriceDisplay';
import DateTimeDisplay from './DateTimeDisplay';
import { cn, dateText } from '../lib/utils';
import Header from './Header';
import TailorStatementReport from './TailorStatementReport';
import { SmartSelect } from './ui/SmartSelect';
import { DatePicker } from './ui/DatePicker';
import { ResponsiveTable } from './ui/ResponsiveTable';
import { IconInput } from './ui/IconInput';
import { useToast } from '../contexts/ToastContext';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import ReportPrintDocument from './ReportPrintDocument';
import { downloadInvoicePDF } from '../utils/pdfGenerator';

import { useStaff } from '../contexts/StaffContext';
import { usePermissions } from '../hooks/usePermissions';
import { useDirection } from '../lib/direction';
import ReportsGeneralTab from './reports/tabs/ReportsGeneralTab';
import ReportsFinancialTab from './reports/tabs/ReportsFinancialTab';
import ReportsProfitLossTab from './reports/tabs/ReportsProfitLossTab';
import ReportsOrdersTab from './reports/tabs/ReportsOrdersTab';
import ReportsInventoryTab from './reports/tabs/ReportsInventoryTab';
import ReportsStaffTab from './reports/tabs/ReportsStaffTab';
import ReportsSuppliersTab from './reports/tabs/ReportsSuppliersTab';
import ReportsVatTab from './reports/tabs/ReportsVatTab';
import ReportsZReportsTab from './reports/tabs/ReportsZReportsTab';
import { DrillDownData } from './reports/drillDown';
import { buildTabExport } from './reports/buildTabExport';
import { ReportTab } from './reports/reportTab';
import { localDateISO } from '../utils/localDate';
import { customerDisplayName } from '../utils/fixedNames';

export default function Reports({ tenantId }: { tenantId: string }) {
  const { t, dir, locale } = useDirection();
  const { currentStaff } = useStaff();
  const { hasPermission, loading: permsLoading } = usePermissions(currentStaff);
  const { modules: verticalModules, workflowStages } = useVerticalConfig();
  const ordersModuleOn = isOrdersModuleOn(verticalModules);
  const tv = useVerticalTerms();
  const { success: toastSuccess, error: toastError, warning: toastWarning } = useToast();
  
  const canViewReports = hasPermission('reports.view');
  const canExportReports = hasPermission('reports.export');
  // seen-permissions-fix-task.md Phase 4: the financial and tax reports follow their own keys.
  const canFinancialReports = hasPermission('reports.financial');
  const canTaxReports = hasPermission('reports.tax');

  const [activeTab, setActiveTab] = useState<ReportTab>('general');

  // Filters
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [selectedStaff, setSelectedStaff] = useState('all');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [excludeTestData, setExcludeTestData] = useState(true);

  // Drill-down
  const [drillDown, setDrillDown] = useState<DrillDownData | null>(null);
  
  // Z-Report
  const [selectedZDate, setSelectedZDate] = useState(() => localDateISO());
  const [dailyZData, setDailyZData] = useState<any | null>(null);
  const [loadingZ, setLoadingZ] = useState(false);

  // Phase 3 of seen-offline-coverage-and-performance-task.md: the whole
  // 9-query bundle below is now one react-query query instead of 9
  // setState calls scattered through a manual try/catch -- initialData
  // seeds synchronously from the same lastKnownCache (localStorage)
  // snapshot Phase 2 already wrote here, so a full reload still shows the
  // last known report instantly; react-query's own cache (staleTime) then
  // covers revisits within the session without a localStorage round-trip.
  const reportsQuery = useQuery({
    queryKey: ['reports_data', tenantId],
    queryFn: async (): Promise<ReportsData> => {
      const [ordersRes, customersRes, inventoryRes, staffRes, rolesRes, purchaseOrdersRes, suppliersRes, shiftEntriesRes, salesReturnsRes, orderItemsRes] = await Promise.all([
        supabase.from('orders').select('*').eq('tenant_id', tenantId).order('order_date', { ascending: false }),
        supabase.from('customers').select('*').eq('tenant_id', tenantId),
        supabase.from('inventory_items').select('*').eq('tenant_id', tenantId),
        // pin_hash intentionally excluded — never expose bcrypt PIN hashes
        // in a multi-row listing (see security note in Staff.tsx).
        supabase.from('staff').select('id, tenant_id, uid, name, email, phone, role, role_id, branch_id, status, must_change_pin, is_test, commission_type, commission_value, has_seen_onboarding, created_at, updated_at').eq('tenant_id', tenantId),
        supabase.from('roles').select('*').or(`tenant_id.is.null,tenant_id.eq.${tenantId}`),
        supabase.from('purchase_orders').select('*, purchase_order_items(*)').eq('tenant_id', tenantId),
        supabase.from('suppliers').select('*').eq('tenant_id', tenantId),
        supabase.from('shift_entries').select('amount, occurred_at, reason').eq('tenant_id', tenantId).eq('entry_type', 'payout'),
        supabase.from('sales_returns').select('refunded_amount, total_amount, returned_at, order_id').eq('tenant_id', tenantId),
        // Bug report (sprint 2 reports engine, 2026-11-17): orders has no
        // `items` column at all -- a POS sale's items live only in
        // order_items (this query), a تفصيل order created directly in
        // "الطلبات" only in orders.notes (decoded below). Every order's
        // `.items` here used to come straight off the raw row, which is
        // always undefined either way -- COGS (profitLossStats) and the
        // Z-report's items-sold/product breakdown were silently always
        // zero/empty for every tenant, not just an edge case.
        supabase.from('order_items').select('order_id, type, item_id, fabric_id, quantity, consumed_meters, name, garment_type, price').eq('tenant_id', tenantId)
      ]);

      if (ordersRes.error) throw ordersRes.error;
      if (customersRes.error) throw customersRes.error;
      if (inventoryRes.error) throw inventoryRes.error;
      if (staffRes.error) throw staffRes.error;

      const supplierNameMap = new Map<string, string>();
      (suppliersRes.data || []).forEach((s: any) => {
        if (s.id && s.name) supplierNameMap.set(s.id, s.name);
      });

      const mappedPurchaseOrders = (purchaseOrdersRes.data || []).map((d: any) => ({
        ...d,
        supplierId: d.supplier_id,
        supplierName: supplierNameMap.get(d.supplier_id) || t('common.unknown_supplier'),
        poNumber: d.po_number,
        tenantId: d.tenant_id,
        branchId: d.branch_id,
        totalAmount: d.total_amount,
        paidAmount: d.paid_amount,
        remainingAmount: d.remaining_amount,
        orderDate: d.order_date,
        orderType: d.po_number?.startsWith('RET') ? 'return' : 'purchase',
        createdBy: d.created_by,
        createdAt: d.created_at,
        updatedAt: d.updated_at,
        items: (d.purchase_order_items || []).map((item: any) => ({
          itemId: item.item_id,
          name: item.name,
          quantity: Number(item.quantity),
          unit: item.unit,
          conversionRate: Number(item.conversion_rate || 1),
          baseQuantity: Number(item.base_quantity || item.quantity),
          pricePerUnit: Number(item.price_per_unit || 0),
          total: Number(item.total || 0)
        }))
      })) as unknown as PurchaseOrder[];

      const mappedSuppliers = (suppliersRes.data || []).map((s: any) => ({
        ...s,
        tenantId: s.tenant_id,
        isTest: s.is_test,
        createdAt: s.created_at
      })) as unknown as Supplier[];

      // order_items only ever has rows for a POS-checkout sale (type:
      // 'ready_made'/'custom' already set correctly by create_pos_sale).
      // A تفصيل order created directly in "الطلبات" never gets an
      // order_items row -- its items are decoded from its own notes
      // column instead (same dual-source merge taxInvoiceService.ts's
      // fetchTaxInvoiceForOrder already uses for the same reason), and
      // normalized to 'custom' since that form never produces anything
      // else.
      const itemsByOrderId = new Map<string, any[]>();
      (orderItemsRes.data || []).forEach((oi: any) => {
        const list = itemsByOrderId.get(oi.order_id) || [];
        list.push({
          type: oi.type,
          itemId: oi.item_id,
          fabricId: oi.fabric_id,
          quantity: oi.quantity,
          consumedMeters: oi.consumed_meters,
          name: oi.name,
          garmentType: oi.garment_type,
          price: oi.price
        });
        itemsByOrderId.set(oi.order_id, list);
      });

      // Map snake_case to camelCase for the UI
      const mappedOrders = (ordersRes.data || []).map(o => {
        const realItems = itemsByOrderId.get(o.id) ||
          (decodeOrderRow(o).items || []).map((item: any) => ({ type: item.type || 'custom', ...item }));
        return {
          ...o,
          customerId: o.customer_id,
          customerName: o.customer_name,
          tenantId: o.tenant_id,
          branchId: o.branch_id,
          shiftId: o.shift_id,
          totalAmount: o.total_amount,
          paidAmount: o.paid_amount,
          remainingAmount: o.remaining_amount,
          taxAmount: o.tax_amount,
          taxRate: o.tax_rate,
          orderDate: o.order_date,
          deliveryDate: o.delivery_date,
          createdBy: o.created_by,
          subTotalAmount: o.subtotal_amount,
          discountAmount: o.discount_amount,
          orderNumber: o.order_number,
          paymentMethod: o.payment_method,
          customerPhone: o.customer_phone,
          isTest: o.is_test,
          items: realItems
        } as Order;
      });

      const mappedCustomers = (customersRes.data || []).map(c => ({
        ...c,
        tenantId: c.tenant_id,
        companyName: c.company_name,
        isB2B: c.is_b2b,
        isTest: c.is_test,
        createdAt: c.created_at
      } as Customer));

      const mappedInventory = (inventoryRes.data || []).map(i => ({
        ...i,
        nameEn: i.name_en,
        minThreshold: i.min_threshold,
        pricePerUnit: i.price_per_unit,
        taxType: 'exclusive',
        supplierId: i.supplier_id,
        tenantId: i.tenant_id,
        mainImage: (Array.isArray(i.images) && i.images.length > 0) ? (i.images[0]?.url || i.images[0]) : undefined,
        collarType: i.collar_type,
        cuffType: i.cuff_type,
        pocketType: i.pocket_type,
        chestStyle: i.chest_style,
        isTest: i.is_test,
        updatedAt: i.updated_at
      } as InventoryItem));

      const mappedStaff = (staffRes.data || []).map(s => ({
        ...s,
        tenantId: s.tenant_id,
        branchId: s.branch_id,
        createdAt: s.created_at
      } as Staff));

      const result: ReportsData = {
        orders: mappedOrders,
        customers: mappedCustomers,
        inventory: mappedInventory,
        staff: mappedStaff,
        roles: rolesRes.data || [],
        purchaseOrders: mappedPurchaseOrders,
        suppliers: mappedSuppliers,
        shiftPayouts: shiftEntriesRes.data || [],
        salesReturns: salesReturnsRes.data || [],
      };
      saveLastKnown(tenantId, 'reports_data', result);
      return result;
    },
    // كان يجلب كل البيانات المالية بلا شرط، والحماية تحدث فقط عند العرض
    // (canViewReports أدناه ~718) -- موظف بلا صلاحية reports.view يصل
    // لهذا المكوّن يحصل فعلياً على كل البيانات في حالة React/الشبكة حتى
    // لو ظهرت له شاشة "الوصول مرفوض" بعد ذلك.
    enabled: !!tenantId && !permsLoading && canViewReports,
    staleTime: 30_000,
    ...lastKnownInitial<ReportsData>(tenantId, 'reports_data'),
  });

  const orders = reportsQuery.data?.orders ?? [];
  const customers = reportsQuery.data?.customers ?? [];
  const inventory = reportsQuery.data?.inventory ?? [];
  const staff = reportsQuery.data?.staff ?? [];
  const roles = reportsQuery.data?.roles ?? [];
  const purchaseOrders = reportsQuery.data?.purchaseOrders ?? [];
  const suppliers = reportsQuery.data?.suppliers ?? [];
  const shiftPayouts = reportsQuery.data?.shiftPayouts ?? [];
  const salesReturns = reportsQuery.data?.salesReturns ?? [];
  const loading = reportsQuery.isLoading;

  useEffect(() => {
    if (!reportsQuery.error) return;
    console.error('Error fetching report data:', reportsQuery.error);
    if (isNetworkFailure(reportsQuery.error)) {
      if (reportsQuery.data) {
        toastWarning(t('offline.showing_cached_reports', 'يتم عرض بيانات مخزَّنة من آخر اتصال، قد لا تكون محدَّثة.'));
      } else {
        handleError(reportsQuery.error, OperationType.LIST, 'reports');
      }
    } else {
      handleError(reportsQuery.error, OperationType.LIST, 'reports');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportsQuery.error]);

  // Filtered Data
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const isTestMatch = !excludeTestData || !(order.isTest || (order as any).is_test);
      const dateMatch = (!dateRange.start || order.orderDate >= dateRange.start) && 
                        (!dateRange.end || order.orderDate <= dateRange.end);
      const staffMatch = selectedStaff === 'all' || order.createdBy === selectedStaff;
      const paymentMatch = paymentStatus === 'all' || 
                          (paymentStatus === 'paid' && order.remainingAmount === 0) ||
                          (paymentStatus === 'partial' && order.remainingAmount > 0 && order.paidAmount > 0) ||
                          (paymentStatus === 'unpaid' && order.paidAmount === 0);
      const searchMatch = !searchTerm ||
                         order.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         String(order.orderNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         order.id.toLowerCase().includes(searchTerm.toLowerCase());
      
      return isTestMatch && dateMatch && staffMatch && paymentMatch && searchMatch;
    });
  }, [orders, dateRange, selectedStaff, paymentStatus, searchTerm, excludeTestData]);

  // Live dropdown preview while typing in the search box -- capped so it
  // stays a quick-glance list rather than duplicating a full table.
  const searchSuggestions = useMemo(() => {
    if (!searchTerm.trim()) return [];
    return filteredOrders.slice(0, 8);
  }, [filteredOrders, searchTerm]);

  // A returned order is set to status 'cancelled' but its original
  // totalAmount/paidAmount are left on the row for audit purposes -- so any
  // revenue/sales figure built from filteredOrders directly would keep
  // counting money that was actually refunded back to the customer. Every
  // financial calculation below uses this non-cancelled subset instead;
  // filteredOrders itself stays the "all orders matching filters" set for
  // status breakdowns and counts that should still show cancelled orders.
  const nonCancelledOrders = useMemo(
    () => filteredOrders.filter(o => o.status !== 'cancelled'),
    [filteredOrders]
  );

  // Weighted-average cost per inventory item, built from every received
  // purchase (all-time, not date-filtered -- a stable baseline cost rather
  // than one that swings with whatever happened to be purchased in the
  // selected range). This is the only real cost data the system has, so
  // COGS below is a weighted-average estimate, not a FIFO/lot-tracked one.
  // Moved above financialStats (it used to sit after it) so financialStats
  // itself can use the real net-profit formula instead of a second,
  // divergent "revenue minus tax only" one -- see costsStats below.
  const avgCostByItemId = useMemo(() => {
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
  }, [purchaseOrders]);

  // Operating expenses: cash payouts logged against shifts (deliveries,
  // small purchases, etc.) -- the only tenant-wide expense ledger this
  // system tracks outside of supplier purchases.
  const filteredShiftPayouts = useMemo(() => {
    return shiftPayouts.filter(e => {
      const d = e.occurred_at?.split('T')[0];
      return (!dateRange.start || d >= dateRange.start) && (!dateRange.end || d <= dateRange.end);
    });
  }, [shiftPayouts, dateRange]);

  // Bug report (sprint 2 reports engine, 2026-11-17): this screen used to
  // carry TWO separate net-profit formulas rendered side by side --
  // financialStats.netProfit ("revenue minus tax only", cash-basis on
  // paidAmount) and profitLossStats.netProfit (real COGS + operating
  // expenses, accrual-basis on totalAmount) -- which could show two
  // different "net profit" numbers on the same screen. The accrual-basis
  // one is the financially correct figure (matches revenue recognized at
  // sale, cost matched against it; cash collected is a timing artifact,
  // not profit), so it's now computed once here and both stats objects
  // below read from it -- same real item data (fixed in the previous
  // commit to actually exist) feeds whichever report tab is open.
  const costsStats = useMemo(() => {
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
    const operatingExpenses = filteredShiftPayouts.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    return { cogs, operatingExpenses };
  }, [nonCancelledOrders, avgCostByItemId, filteredShiftPayouts]);

  // Financial Calculations
  const financialStats = useMemo(() => {
    const totalRevenue = nonCancelledOrders.reduce((sum, o) => sum + (o.paidAmount || 0), 0);
    const totalSales = nonCancelledOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const totalTax = nonCancelledOrders.reduce((sum, o) => sum + (o.taxAmount || 0), 0);
    const netProfit = (totalSales - totalTax) - costsStats.cogs - costsStats.operatingExpenses;
    const totalReturnsValue = filteredOrders
      .filter(o => o.status === 'cancelled')
      .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

    // Sales by Payment Method
    const paymentMethods = nonCancelledOrders.reduce((acc: any, o) => {
      const method = o.paymentMethod === 'cash' ? t('billing.modal_method_cash') :
                    o.paymentMethod === 'network' ? t('common.payment_methods.network') :
                    o.paymentMethod === 'cash_on_delivery' ? t('orders.payment_on_delivery_short') : t('common.other');
      acc[method] = (acc[method] || 0) + (o.paidAmount || 0);
      return acc;
    }, {});

    const paymentChartData = Object.entries(paymentMethods).map(([name, value]) => ({ name, value }));

    // Revenue Trend
    const trendData = nonCancelledOrders.reduce((acc: any, o) => {
      const date = o.orderDate.split('T')[0];
      if (!acc[date]) acc[date] = { date, revenue: 0, sales: 0 };
      acc[date].revenue += (o.paidAmount || 0);
      acc[date].sales += (o.totalAmount || 0);
      return acc;
    }, {});

    const trendChartData = Object.values(trendData).sort((a: any, b: any) => a.date.localeCompare(b.date));

    return { totalRevenue, totalSales, totalTax, netProfit, totalReturnsValue, paymentChartData, trendChartData };
  }, [nonCancelledOrders, filteredOrders, costsStats, t]);

  // Purchase orders within the selected date range (the staff/payment-status
  // filters only make sense for sales orders, so purchases only respect the
  // date range and search term).
  const filteredPurchaseOrders = useMemo(() => {
    return purchaseOrders.filter(po => {
      const dateMatch = (!dateRange.start || po.orderDate >= dateRange.start) &&
                        (!dateRange.end || po.orderDate <= dateRange.end);
      const searchMatch = !searchTerm ||
                         po.supplierName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (po.poNumber || (po as any).po_number || '').toLowerCase().includes(searchTerm.toLowerCase());
      return dateMatch && searchMatch;
    });
  }, [purchaseOrders, dateRange, searchTerm]);

  // Sales returns / credit notes issued within the selected date range --
  // used to net their VAT portion out of output VAT below (item 1.9:
  // outputVat previously ignored refunds entirely, overstating VAT owed).
  const filteredSalesReturns = useMemo(() => {
    return salesReturns.filter(r => {
      const d = r.returned_at?.split('T')[0];
      return (!dateRange.start || d >= dateRange.start) && (!dateRange.end || d <= dateRange.end);
    });
  }, [salesReturns, dateRange]);

  // Profit & Loss: unlike the "simplified" netProfit above (revenue minus
  // tax only), this estimates real cost of goods sold from the weighted
  // average purchase cost of what was actually sold -- ready-made items by
  // itemId/quantity, custom garments by fabricId/consumedMeters -- then
  // subtracts logged cash-drawer expenses too.
  const profitLossStats = useMemo(() => {
    const { cogs, operatingExpenses } = costsStats;
    const netSalesExclVat = financialStats.totalSales - financialStats.totalTax;
    const grossProfit = netSalesExclVat - cogs;
    const grossMargin = netSalesExclVat > 0 ? (grossProfit / netSalesExclVat) * 100 : 0;

    // Same figure as financialStats.netProfit -- kept as its own field
    // here (rather than imported) so this tab's chartData can list it
    // alongside netSalesExclVat/cogs/operatingExpenses as one breakdown.
    const netProfit = financialStats.netProfit;
    const netMargin = netSalesExclVat > 0 ? (netProfit / netSalesExclVat) * 100 : 0;

    const chartData = [
      { name: t('reports.pl_net_sales'), value: netSalesExclVat },
      { name: t('reports.pl_cogs'), value: cogs },
      { name: t('reports.pl_expenses'), value: operatingExpenses },
      { name: t('reports.pl_net_profit'), value: netProfit },
    ];

    return { netSalesExclVat, cogs, grossProfit, grossMargin, operatingExpenses, netProfit, netMargin, chartData };
  }, [costsStats, financialStats, t]);

  // Suppliers & Purchases
  const supplierStats = useMemo(() => {
    const purchasesOnly = filteredPurchaseOrders.filter(po =>
      (po.orderType || (po as any).order_type || 'purchase') === 'purchase' && po.status === 'received'
    );
    const returnsOnly = filteredPurchaseOrders.filter(po =>
      (po.orderType || (po as any).order_type) === 'return' && po.status === 'returned'
    );

    const totalPurchases = purchasesOnly.reduce((sum, po) => sum + (po.totalAmount || 0), 0);
    const totalPurchaseReturns = returnsOnly.reduce((sum, po) => sum + (po.totalAmount || 0), 0);

    const bySupplier = new Map<string, { id: string; name: string; purchases: number; returns: number }>();
    purchasesOnly.forEach(po => {
      const id = po.supplierId || (po as any).supplier_id;
      const entry = bySupplier.get(id) || { id, name: po.supplierName, purchases: 0, returns: 0 };
      entry.purchases += po.totalAmount || 0;
      bySupplier.set(id, entry);
    });
    returnsOnly.forEach(po => {
      const id = po.supplierId || (po as any).supplier_id;
      const entry = bySupplier.get(id) || { id, name: po.supplierName, purchases: 0, returns: 0 };
      entry.returns += po.totalAmount || 0;
      bySupplier.set(id, entry);
    });

    const supplierBreakdown = Array.from(bySupplier.values())
      .map(v => ({ ...v, net: v.purchases - v.returns }))
      .sort((a, b) => b.net - a.net);

    const totalOutstandingBalance = suppliers
      .filter(s => !excludeTestData || !s.isTest)
      .reduce((sum, s) => sum + (s.balance || 0), 0);

    const trendMap: Record<string, number> = {};
    purchasesOnly.forEach(po => {
      const d = po.orderDate.split('T')[0];
      trendMap[d] = (trendMap[d] || 0) + (po.totalAmount || 0);
    });
    const purchasesTrend = Object.entries(trendMap)
      .map(([date, total]) => ({ date, total }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return { totalPurchases, totalPurchaseReturns, supplierBreakdown, totalOutstandingBalance, purchasesTrend, purchasesOnly, returnsOnly };
  }, [filteredPurchaseOrders, suppliers, excludeTestData]);

  // The shop's tax settings (rate, on/off) for the VAT summary -- the shared
  // tenants read (lib/tenantRow), usually already in hand from the identity.
  const taxQuery = useQuery({
    queryKey: ['tenant_tax', tenantId],
    queryFn: async (): Promise<TailoringTax> => resolveTailoringTax((await readTenantRow(tenantId)).data),
    enabled: !!tenantId,
    staleTime: 60_000,
  });

  // VAT: purchases carry no tax line of their own (VAT-inclusive); refunds
  // take their original order's stored rate. The shop's rate and on/off come
  // from its settings, no longer a fixed 15% (team review M-17) -- see
  // utils/vatReport.ts. Until the settings are read, 15% on, as before.
  const vatStats = useMemo(() => {
    const orderTaxRate = new Map<string, number | null | undefined>();
    orders.forEach((o: any) => {
      if (!o?.id) return;
      const rate = o.taxRate ?? o.tax_rate;
      // tax_rate defaults to 0: a 0 next to a stored tax amount is an old
      // row that never set it, so its rate is unknown (the shop's is used).
      const taxed = Number(o.taxAmount ?? o.tax_amount ?? 0) > 0;
      orderTaxRate.set(o.id, Number(rate) === 0 && taxed ? null : rate);
    });
    return computeVatSummary({
      outputTaxOnSales: financialStats.totalTax,
      refunds: filteredSalesReturns,
      orderTaxRate,
      purchasesTotal: supplierStats.totalPurchases,
      purchaseReturnsTotal: supplierStats.totalPurchaseReturns,
      tax: taxQuery.data ?? { enabled: true, vatRatePercentage: 15, taxType: 'exclusive' },
    });
  }, [financialStats, supplierStats, filteredSalesReturns, orders, taxQuery.data]);

  // Order Stats
  const orderStats = useMemo(() => {
    // By the stage's phase, whatever the vertical calls it (seen-open-verticals-task.md, phase 0).
    const phaseCounts = countByPhase(filteredOrders as any[], workflowStages);

    const statusChartData = [
      { name: t('inventory.status_pending'), value: phaseCounts.received, key: 'received' },
      { name: t('reports.status_in_workshop'), value: phaseCounts.in_progress, key: 'in_progress' },
      { name: t('dashboard.ready'), value: phaseCounts.ready, key: 'ready' },
      { name: t('common.delivered'), value: phaseCounts.delivered, key: 'delivered' },
      { name: t('common.status_cancelled'), value: phaseCounts.cancelled, key: 'cancelled' },
    ];

    // Delayed Orders (Simplified: orders older than 7 days and not delivered)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const delayedOrders = filteredOrders.filter(o => 
      !['delivered', 'cancelled'].includes(getOrderPhase(o as any, workflowStages)) && 
      new Date(o.orderDate) < sevenDaysAgo
    );

    // Average Completion Time
    const completedOrders = filteredOrders.filter(o => isDeliveredOrder(o as any, workflowStages));
    const deliveredKeys = new Set([...finishedStageKeys(workflowStages)].filter((k) => k === 'delivered' || workflowStages.some((st) => st.stage_key === k && st.phase === 'delivered')));
    let totalDays = 0;
    completedOrders.forEach(o => {
      const start = new Date(o.orderDate);
      const end = new Date(o.history.find(h => deliveredKeys.has(String(h.status)))?.updatedAt || o.orderDate);
      totalDays += (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
    });
    const avgTime = completedOrders.length > 0 ? (totalDays / completedOrders.length).toFixed(1) : '0';

    return { statusChartData, delayedCount: delayedOrders.length, delayedOrders, avgTime };
  }, [filteredOrders, t, workflowStages]);

  // Filtered Inventory
  const filteredInventory = useMemo(() => {
    return inventory.filter(item => {
      const isTestMatch = !excludeTestData || !item.isTest;
      return isTestMatch;
    });
  }, [inventory, excludeTestData]);

  // Inventory Stats
  const inventoryStats = useMemo(() => {
    const lowStockItems = filteredInventory.filter(item => item.quantity <= item.minThreshold);
    const topItems = [...filteredInventory].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
    
    return { lowStockItems, topItems };
  }, [filteredInventory]);

  // Staff Performance
  const staffStats = useMemo(() => {
    const performance = staff.map(s => {
      const staffOrders = nonCancelledOrders.filter(o => o.createdBy === s.id);
      const totalSales = staffOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
      const completedItems = staffOrders.filter(o => isDeliveredOrder(o as any, workflowStages)).length;

      return {
        name: s.name,
        sales: totalSales,
        completed: completedItems,
        role: s.role
      };
    }).sort((a, b) => b.sales - a.sales);

    return { performance };
  }, [staff, nonCancelledOrders, workflowStages]);

  // Detailed Employee Performance
  const staffWithPerformance = useMemo(() => {
    return staff.map(s => {
      const staffOrders = filteredOrders.filter(o => o.assignedTo === s.id || o.createdBy === s.id);
      const assignedOrders = filteredOrders.filter(o => o.assignedTo === s.id);
      const ordersToCount = assignedOrders.length > 0 ? assignedOrders : staffOrders;

      const totalHandled = ordersToCount.length;
      const completed = ordersToCount.filter(o => isCompletedOrder(o as any, workflowStages)).length;
      const active = ordersToCount.filter(o => isActiveOrder(o as any, workflowStages)).length;
      const rate = totalHandled > 0 ? Math.round((completed / totalHandled) * 100) : 0;
      const roleName = roles.find(r => r.roleKey === s.role || r.id === s.role)?.name || t(`permissions.roles.${s.role}.name`, s.role); // T2 (round 2): never the raw «owner»

      return {
        ...s,
        roleName,
        totalHandled,
        completed,
        active,
        rate,
        ordersToCount
      };
    }).sort((a, b) => b.completed - a.completed);
  }, [staff, filteredOrders, roles, workflowStages]);

  // Customer Behavior
  const customerStats = useMemo(() => {
    const filteredCustomers = customers.filter(c => !excludeTestData || !c.isTest);
    const customerPurchases = filteredCustomers.map(c => {
      const customerOrders = nonCancelledOrders.filter(o => o.customerId === c.id || o.customerPhone === c.phone);
      const totalSpent = customerOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
      const orderCount = customerOrders.length;

      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        totalSpent,
        orderCount
      };
    }).filter(c => c.orderCount > 0).sort((a, b) => b.totalSpent - a.totalSpent);

    const topCustomers = customerPurchases.slice(0, 5);
    
    // Calculate returning vs new customers (simplified: 1 order = new, >1 = returning)
    const newCustomers = customerPurchases.filter(c => c.orderCount === 1).length;
    const returningCustomers = customerPurchases.filter(c => c.orderCount > 1).length;

    const retentionChartData = [
      { name: t('reports.new_customers'), value: newCustomers },
      { name: t('reports.returning_customers'), value: returningCustomers }
    ];

    return { topCustomers, retentionChartData, totalActiveCustomers: customerPurchases.length };
  }, [customers, nonCancelledOrders, excludeTestData, t]);

  const fetchDailyZReport = async (date: string) => {
    setLoadingZ(true);
    try {
      const { data: shifts, error } = await supabase
        .from('shifts')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('status', 'closed')
        .gte('end_time', `${date}T00:00:00Z`)
        .lte('end_time', `${date}T23:59:59Z`);

      if (error) throw error;

      if (!shifts || shifts.length === 0) {
        setDailyZData(null);
        toastWarning(t('reports.no_shifts_found', 'لم يتم العثور على ورديات مغلقة لهذا التاريخ لتوليد التقرير المجمع'));
        return;
      }

      // Consolidate Totals
      const consolidatedTotals = shifts.reduce((acc, s) => {
        const t = s.totals!;
        return {
          cash: acc.cash + t.cash,
          card: acc.card + t.card,
          bank_transfer: acc.bank_transfer + t.bank_transfer,
          credit: acc.credit + t.credit,
          cashReturns: acc.cashReturns + t.cashReturns,
          totalReturns: acc.totalReturns + t.totalReturns,
          returnCount: acc.returnCount + (t.returnCount || 0),
          expenses: acc.expenses + t.expenses,
          taxes: acc.taxes + t.taxes,
          totalSales: acc.totalSales + t.totalSales,
          grossSales: acc.grossSales + (t.grossSales || t.totalSales),
          discounts: acc.discounts + (t.discounts || 0), orderCollections: acc.orderCollections + (t.orderCollections || 0), offerDiscounts: acc.offerDiscounts + (t.offerDiscounts || 0)
        };
      }, {
        cash: 0, card: 0, bank_transfer: 0, credit: 0, cashReturns: 0, totalReturns: 0,
        returnCount: 0, expenses: 0, taxes: 0, totalSales: 0, grossSales: 0, discounts: 0, orderCollections: 0, offerDiscounts: 0
      });

      const startTimes = shifts.map(s => new Date(s.start_time).getTime());
      const endTimes = shifts.map(s => new Date(s.end_time!).getTime());

      // Order count / items sold / product breakdown are computed fresh
      // from the already-loaded orders for this date rather than summed
      // from each shift's stored totals -- those totals may predate this
      // field on older shifts, which would silently understate a
      // multi-shift day instead of reflecting what was actually sold.
      const dayOrders = orders.filter(o => o.orderDate?.startsWith(date) && o.status !== 'cancelled');
      const orderCount = dayOrders.length;
      let itemsSoldCount = 0;
      const productMap = new Map<string, { name: string; quantity: number; total: number }>();
      dayOrders.forEach(o => {
        (o.items || []).forEach((item: any) => {
          const qty = Number(item.quantity || 0);
          itemsSoldCount += qty;
          const key = item.type === 'custom' ? (item.garmentType || t('orders.custom_thobe')) : (item.name || t('orders.ready_made'));
          const entry = productMap.get(key) || { name: key, quantity: 0, total: 0 };
          entry.quantity += qty;
          entry.total += Number(item.price || 0) * qty;
          productMap.set(key, entry);
        });
      });
      const productBreakdown = Array.from(productMap.values()).sort((a, b) => b.quantity - a.quantity);

      setDailyZData({
        id: `EOD-${date}`,
        tenantId,
        staffName: t('reports.consolidated_staff_name'),
        startTime: new Date(Math.min(...startTimes)).toISOString(),
        endTime: new Date(Math.max(...endTimes)).toISOString(),
        openingBalance: shifts.find(s => new Date(s.start_time).getTime() === Math.min(...startTimes))?.opening_balance || 0,
        actualCash: shifts.reduce((sum, s) => sum + (s.actual_cash || 0), 0),
        expectedCash: shifts.reduce((sum, s) => sum + (s.expected_cash || 0), 0),
        discrepancy: shifts.reduce((sum, s) => sum + (s.discrepancy || 0), 0),
        totals: { ...consolidatedTotals, orderCount, itemsSoldCount, productBreakdown },
        type: 'daily'
      });
      
      toastSuccess(t('reports.z_report_success', 'تم توليد التقرير المالي المجمع بنجاح'));
    } catch (error: any) {
      console.error('Error fetching Z-report:', error);
      toastError(error ? getFriendlyErrorMessage(error) : t('reports.z_report_error', 'حدث خطأ أثناء توليد التقرير المالي المجمع'));
    } finally {
      setLoadingZ(false);
    }
  };

  const exportToExcel = (data: any[], filename: string) => {
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Report");
    XLSX.writeFile(workbook, `${filename}.xlsx`);
  };

  if (loading || permsLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-surface-muted">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand"></div>
      </div>
    );
  }

  if (!canViewReports) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] text-right" dir={dir}>
        <div className="p-6 bg-[var(--seen-danger-bg)] text-danger rounded-2xl mb-6">
          <AlertTriangle size={48} />
        </div>
        <h2 className="text-2xl font-black text-content mb-2">{t('reports.access_denied_title')}</h2>
        <p className="text-content-muted font-bold">{t('reports.access_denied_desc')}</p>
      </div>
    );
  }

  const reportTabs = [
    { id: 'general', label: t('reports.tab_general'), icon: TrendingUp },
    ...(canFinancialReports ? [
      { id: 'financial' as ReportTab, label: t('dashboard.grid.finance'), icon: DollarSign },
      { id: 'profit_loss' as ReportTab, label: t('reports.tab_profit_loss'), icon: TrendingUp },
    ] : []),
    // A shop that takes no orders (a fabric store) has no orders / tailors tabs (Phase 6).
    ...(ordersModuleOn ? [{ id: 'orders' as ReportTab, label: t('reports.tab_orders'), icon: ShoppingBag }] : []),
    { id: 'inventory', label: t('inventory.reports'), icon: Package },
    { id: 'staff', label: t('reports.tab_staff_customers'), icon: Users },
    { id: 'suppliers_purchases', label: t('reports.tab_suppliers_purchases'), icon: Truck },
    ...(canTaxReports ? [{ id: 'vat' as ReportTab, label: t('reports.tab_vat'), icon: Landmark }] : []),
    ...(canFinancialReports ? [{ id: 'zreports' as ReportTab, label: t('reports.tab_zreports'), icon: Calculator }] : []),
    ...(ordersModuleOn ? [{ id: 'tailor_commissions' as ReportTab, label: tv('reports.tab_tailor_commissions'), icon: Scissors }] : []),
  ];
  const activeTabLabel = reportTabs.find(tab => tab.id === activeTab)?.label || '';

  const printDateRangeLabel = (dateRange.start || dateRange.end)
    ? `${dateRange.start || '...'} ${t('common.to', 'إلى')} ${dateRange.end || '...'}`
    : undefined;

  // Data behind the active tab's export, shaped for the plain document
  // layout in ReportPrintDocument instead of the live dashboard's cards
  // and charts. Kept in one place so every tab's PDF export goes through
  // the exact same simple, dependable render-to-canvas pipeline used for
  // invoices and the Z-Report, rather than the browser's print dialog.
  const { printKpis, printTables } = buildTabExport(activeTab, {
    t, financialStats, filteredOrders, orderStats, nonCancelledOrders, profitLossStats,
    inventoryStats, customerStats, staffWithPerformance, supplierStats, vatStats, dailyZData,
  });

  return (
    <div className="space-y-4 main-640:space-y-8 text-right pb-20 px-2 main-640:px-0" dir={dir}>
      <Header 
        tenantId={tenantId} 
        title={t('reports.title')} 
        subtitle={t('reports.subtitle')}
      >
        <div className="flex flex-col main-640:flex-row gap-2.5 w-full main-640:w-auto">
          <button 
            onClick={() => canExportReports && exportToExcel(filteredOrders, `orders_report_${activeTab}`)}
            disabled={!canExportReports}
            className={cn(
              "flex-1 main-640:flex-none flex items-center justify-center gap-2 px-4 main-640:px-6 py-2.5 main-640:py-3 bg-surface border border-border rounded-xl main-640:rounded-2xl text-content-muted hover:bg-surface-muted font-black text-sm transition-all shadow-sm",
              !canExportReports && "opacity-50 cursor-not-allowed"
            )}
          >
            <FileSpreadsheet size={16} className="text-success main-640:w-5 main-640:h-5" />
            <span>{t('dashboard.export_excel')}</span>
          </button>
          <button
            onClick={() => canExportReports && downloadInvoicePDF('reports-printable-area', `${activeTabLabel}.pdf`)}
            disabled={!canExportReports}
            className={cn(
              "flex-1 main-640:flex-none flex items-center justify-center gap-2 px-4 main-640:px-6 py-2.5 main-640:py-3 bg-brand text-white rounded-xl main-640:rounded-2xl hover:bg-brand/90 font-black text-sm transition-all shadow-lg shadow-brand/10",
              !canExportReports && "opacity-50 cursor-not-allowed"
            )}
          >
            <Download size={16} className="main-640:w-5 main-640:h-5" />
            <span>{t('dashboard.export_pdf')}</span>
          </button>
        </div>
      </Header>

      <ReportPrintDocument
        id="reports-printable-area"
        reportTitle={`${t('reports.title')} — ${activeTabLabel}`}
        dateRangeLabel={printDateRangeLabel}
        kpis={printKpis}
        tables={printTables}
      />

      {/* Filters Bar */}
      {/* The filters wrap on a 1024-1280 page: the search keeps its own line until there is room for both (seen-ui-responsive-alignment-audit-task.md, layout guard). */}
      <div id="reports-filters-bar" className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm flex flex-col main-1280:flex-row main-1280:items-center gap-4 main-640:gap-6">
        <div className="relative w-full main-1280:flex-1">
          <IconInput
            id="reports-search-input"
            type="text"
            startIcon={Search}
            placeholder={t('dashboard.cashier.search_placeholder')} aria-label={t('dashboard.cashier.search_placeholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setTimeout(() => setIsSearchFocused(false), 150)}
            autoComplete="off"
          />

          {/* Live search results dropdown */}
          {isSearchFocused && searchTerm.trim() && (
            <div className="absolute z-30 top-[calc(100%+6px)] inset-x-0 bg-surface border border-border rounded-2xl shadow-xl overflow-hidden max-h-80 overflow-y-auto">
              {searchSuggestions.length > 0 ? (
                searchSuggestions.map(order => (
                  <button
                    key={order.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setIsSearchFocused(false);
                      setDrillDown({
                        title: t('reports.drilldown_orders_title', { name: order.customerName }),
                        data: [order],
                        columns: [
                          { key: 'id', label: t('dashboard.cashier.col_order_number') },
                          { key: 'customerName', label: t('common.customer') },
                          { key: 'totalAmount', label: t('common.amount'), type: 'currency' },
                          { key: 'orderDate', label: t('common.date'), type: 'date' },
                          { key: 'status', label: t('common.status'), type: 'status' }
                        ]
                      });
                    }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted/60 transition-colors text-right border-b border-border last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-black text-content truncate">
                        {customerDisplayName(order.customerName, t)} <span className="text-content-muted font-bold">#{order.orderNumber ?? order.id.slice(-6).toUpperCase()}</span>
                      </p>
                      <p className="text-sm text-content-muted font-bold mt-0.5">
                        <DateTimeDisplay date={order.orderDate} showTime={false} />
                      </p>
                    </div>
                    <span className="text-sm font-black text-brand shrink-0"><PriceDisplay amount={order.totalAmount} /></span>
                  </button>
                ))
              ) : (
                <div className="px-4 py-6 text-center text-sm font-bold text-content-muted">
                  {t('pos.no_orders')}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col main-640:flex-row main-640:flex-wrap items-stretch main-640:items-center gap-3 w-full main-1280:w-auto">
          {/* Start Date */}
          <div className="flex-1 main-640:flex-none min-w-[130px] main-900:min-w-[150px]">
            <DatePicker
              id="reports-date-start"
              value={dateRange.start}
              onChange={(val) => setDateRange({ ...dateRange, start: val })}
              placeholder={t('common.from', 'من')}
            />
          </div>

          {/* End Date */}
          <div className="flex-1 main-640:flex-none min-w-[130px] main-900:min-w-[150px]">
            <DatePicker
              id="reports-date-end"
              value={dateRange.end}
              onChange={(val) => setDateRange({ ...dateRange, end: val })}
              placeholder={t('common.to', 'إلى')}
            />
          </div>

          <div className="flex-1 main-640:flex-none main-640:min-w-[160px]">
            <SmartSelect
              value={selectedStaff}
              onChange={(val) => setSelectedStaff(val)}
              options={[
                { value: 'all', label: t('reports.filter_all_staff') },
                ...staff.map(s => ({ value: s.id, label: s.name }))
              ]}
              className="bg-surface-muted"
            />
          </div>

          <div className="flex-1 main-640:flex-none main-640:min-w-[160px]">
            <SmartSelect
              value={paymentStatus}
              onChange={(val) => setPaymentStatus(val)}
              options={[
                { value: 'all', label: t('reports.filter_all_payment_statuses') },
                { value: 'paid', label: t('orders.fully_paid') },
                { value: 'partial', label: t('common.payment_methods.partial') },
                { value: 'unpaid', label: t('reports.payment_unpaid') }
              ]}
              className="bg-surface-muted"
            />
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-surface to-transparent z-10" />
        <div id="reports-tabs-nav-container" className="w-full overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <div className="flex items-center gap-1.5 main-640:gap-2 bg-surface p-1.5 main-640:p-2 rounded-2xl border border-border shadow-sm w-max">
          {reportTabs.map((tab) => (
            <button
              id={`tab-btn-${tab.id}`}
              key={tab.id}
              onClick={() => setActiveTab(tab.id as ReportTab)}
              className={cn(
                "flex items-center gap-1.5 main-640:gap-2 px-3 main-640:px-6 py-2 main-640:py-3 rounded-lg main-640:rounded-2xl font-black text-sm transition-all shrink-0",
                activeTab === tab.id 
                  ? "bg-brand text-white shadow-lg shadow-brand/10" 
                  : "text-content-muted hover:bg-surface-muted"
              )}
            >
              <tab.icon size={16} className="main-640:w-[18px] main-640:h-[18px]" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
        </div>
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="space-y-4 main-640:space-y-8"
        >
          {activeTab === 'general' && (
            // StatCard on an AutoGrid (seen-responsive-layout-task.md Phase 3): the
            // amounts used to be cut ("truncate") inside a fixed four-column row.
            <ReportsGeneralTab
              t={t}
              financialStats={financialStats}
              filteredOrders={filteredOrders}
              orderStats={orderStats}
              locale={locale}
            />
          )}

          {activeTab === 'financial' && (
            <ReportsFinancialTab
              t={t}
              financialStats={financialStats}
              nonCancelledOrders={nonCancelledOrders}
            />
          )}

          {activeTab === 'profit_loss' && (
            <ReportsProfitLossTab
              t={t}
              profitLossStats={profitLossStats}
            />
          )}

          {activeTab === 'orders' && (
            <ReportsOrdersTab
              t={t}
              orderStats={orderStats}
              setDrillDown={setDrillDown}
              filteredOrders={filteredOrders}
              workflowStages={workflowStages}
            />
          )}

          {activeTab === 'inventory' && (
            <ReportsInventoryTab
              t={t}
              inventoryStats={inventoryStats}
            />
          )}

          {activeTab === 'staff' && (
            <ReportsStaffTab
              t={t}
              staffWithPerformance={staffWithPerformance}
              setDrillDown={setDrillDown}
              staffStats={staffStats}
              customerStats={customerStats}
            />
          )}

          {activeTab === 'suppliers_purchases' && (
            <ReportsSuppliersTab
              t={t}
              supplierStats={supplierStats}
              setDrillDown={setDrillDown}
            />
          )}

          {activeTab === 'vat' && (
            <ReportsVatTab
              t={t}
              vatStats={vatStats}
            />
          )}

          {activeTab === 'zreports' && (
            <ReportsZReportsTab
              t={t}
              selectedZDate={selectedZDate}
              setSelectedZDate={setSelectedZDate}
              fetchDailyZReport={fetchDailyZReport}
              loadingZ={loadingZ}
              dailyZData={dailyZData}
              setDailyZData={setDailyZData}
            />
          )}

          {activeTab === 'tailor_commissions' && (
            <TailorStatementReport tenantId={tenantId} />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Drill-down Modal */}
      <AnimatePresence>
        {drillDown && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 main-640:p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-md" 
              onClick={() => setDrillDown(null)} 
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-surface w-full max-w-5xl rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[90vh] border border-border"
            >
              <div className="p-4 main-640:p-8 border-b border-border flex flex-col main-640:flex-row gap-4 justify-between main-640:items-center bg-surface-muted/50">
                <div className="flex items-center gap-3 main-640:gap-4">
                  <div className="p-2.5 main-640:p-4 bg-brand text-white rounded-xl main-640:rounded-2xl shadow-lg shadow-brand/10 shrink-0">
                    <FileText size={20} className="main-640:w-6 main-640:h-6" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base main-640:text-2xl font-black text-content truncate">{drillDown.title}</h2>
                    <p className="text-sm text-content-muted font-bold uppercase">{t('reports.drilldown_subtitle')}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between main-640:justify-end gap-3 w-full main-640:w-auto border-t main-640:border-0 pt-3 main-640:pt-0 border-border">
                  <button 
                    onClick={() => exportToExcel(drillDown.data, drillDown.title)}
                    className="flex-1 main-640:flex-none flex items-center justify-center gap-2 bg-[var(--seen-success-bg)] px-4 py-2 main-640:py-2.5 rounded-xl border border-success/20 text-sm font-bold text-success hover:bg-success/20 transition-all"
                  >
                    <FileSpreadsheet size={16} />
                    {t('dashboard.export_excel')}
                  </button>
                  <button onClick={() => setDrillDown(null)} className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm shrink-0">
                    <X size={20} className="text-content-muted main-640:w-6 main-640:h-6" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 main-640:p-8">
                <div className="bg-surface rounded-2xl border border-border overflow-hidden">
                  <ResponsiveTable
                    breakpoint="sm"
                    cards={drillDown.data.map((row, i) => (
                      <div key={i} className="p-4 space-y-2">
                        {drillDown.columns.map((col, idx) => (
                          <div key={idx} className={cn("flex items-center justify-between gap-3 text-sm", idx === 0 && "font-black text-content")}>
                            <span className="text-content-muted font-bold text-sm shrink-0">{col.label}</span>
                            <span className="font-bold text-content text-end">
                              {col.type === 'currency' ? <PriceDisplay amount={row[col.key]} /> :
                               col.type === 'date' ? dateText(row[col.key]) :
                               col.type === 'status' ? (
                                 <span className="px-2 py-1 bg-surface-muted rounded-lg text-sm text-content-muted">
                                   {row[col.key]}
                                 </span>
                               ) : row[col.key]}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                    table={
                      <table className="w-full text-right min-w-max">
                        <thead className="bg-surface-muted text-sm font-black text-content-muted uppercase">
                          <tr>
                            {drillDown.columns.map((col, idx) => (
                              <th key={idx} className="px-6 py-4">{col.label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {drillDown.data.map((row, i) => (
                            <tr key={i} className="hover:bg-brand/5 transition-colors">
                              {drillDown.columns.map((col, idx) => (
                                <td key={idx} className="px-6 py-4 text-sm font-bold text-content">
                                  {col.type === 'currency' ? <PriceDisplay amount={row[col.key]} /> :
                                   col.type === 'date' ? dateText(row[col.key]) :
                                   col.type === 'status' ? (
                                     <span className="px-2 py-1 bg-surface-muted rounded-lg text-sm text-content-muted">
                                       {row[col.key]}
                                     </span>
                                   ) : row[col.key]}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    }
                  />
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
