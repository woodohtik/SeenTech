/**
 * The reports' data (seen-reports-by-role-study.md, ف4: moved as it was from
 * src/components/Reports.tsx, to be scoped by permission here).
 */
import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { supabase } from '../../lib/supabase/client';
import { saveLastKnown, lastKnownInitial } from '../../lib/offline/lastKnownCache';
import { Order, Customer, InventoryItem, Staff, Role, PurchaseOrder, Supplier } from '../../types';
import { decodeOrderRow } from '../../utils/orderHistoryHelper';

export interface ReportsData {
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

/** The whole reports, or the stock and suppliers only (reports.inventory, seen-reports-by-role-study.md ف4). */
export type ReportsScope = 'all' | 'inventory';

/** Each scope keeps its own last known copy: the stock-only page never starts from a manager's full one. */
export const REPORTS_CACHE_KEY = { all: 'reports_data', inventory: 'reports_data_inventory' } as const;

export async function loadReportsData(tenantId: string, t: TFunction, scope: ReportsScope): Promise<ReportsData> {
  const full = scope === 'all';
  const none = { data: [] as any[], error: null };
  const [ordersRes, customersRes, inventoryRes, staffRes, rolesRes, purchaseOrdersRes, suppliersRes, shiftEntriesRes, salesReturnsRes, orderItemsRes] = await Promise.all([
    // With each order's payments: «المبيعات حسب طريقة الدفع» sums them by their own way (seen-split-payment-task.md).
    !full ? none : supabase.from('orders').select('*, payments(method, amount)').eq('tenant_id', tenantId).order('order_date', { ascending: false }),
    !full ? none : supabase.from('customers').select('*').eq('tenant_id', tenantId),
    supabase.from('inventory_items').select('*').eq('tenant_id', tenantId),
    // pin_hash intentionally excluded — never expose bcrypt PIN hashes
    // in a multi-row listing (see security note in Staff.tsx).
    !full ? none : supabase.from('staff').select('id, tenant_id, uid, name, email, phone, role, role_id, branch_id, status, must_change_pin, is_test, commission_type, commission_value, has_seen_onboarding, created_at, updated_at').eq('tenant_id', tenantId),
    !full ? none : supabase.from('roles').select('*').or(`tenant_id.is.null,tenant_id.eq.${tenantId}`),
    supabase.from('purchase_orders').select('*, purchase_order_items(*)').eq('tenant_id', tenantId),
    supabase.from('suppliers').select('*').eq('tenant_id', tenantId),
    !full ? none : supabase.from('shift_entries').select('amount, occurred_at, reason').eq('tenant_id', tenantId).eq('entry_type', 'payout'),
    !full ? none : supabase.from('sales_returns').select('refunded_amount, total_amount, returned_at, order_id').eq('tenant_id', tenantId),
    // Bug report (sprint 2 reports engine, 2026-11-17): orders has no
    // `items` column at all -- a POS sale's items live only in
    // order_items (this query), a تفصيل order created directly in
    // "الطلبات" only in orders.notes (decoded below). Every order's
    // `.items` here used to come straight off the raw row, which is
    // always undefined either way -- COGS (profitLossStats) and the
    // Z-report's items-sold/product breakdown were silently always
    // zero/empty for every tenant, not just an edge case.
    !full ? none : supabase.from('order_items').select('order_id, type, item_id, fabric_id, quantity, consumed_meters, name, garment_type, price').eq('tenant_id', tenantId)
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
      payments: o.payments,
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
  saveLastKnown(tenantId, REPORTS_CACHE_KEY[scope], result);
  return result;
}

export function useReportsData(tenantId: string, enabled: boolean, t: TFunction, scope: ReportsScope = 'all') {
// Phase 3 of seen-offline-coverage-and-performance-task.md: the whole
// 9-query bundle below is now one react-query query instead of 9
// setState calls scattered through a manual try/catch -- initialData
// seeds synchronously from the same lastKnownCache (localStorage)
// snapshot Phase 2 already wrote here, so a full reload still shows the
// last known report instantly; react-query's own cache (staleTime) then
// covers revisits within the session without a localStorage round-trip.
  return useQuery({
    queryKey: scope === 'all' ? ['reports_data', tenantId] : ['reports_data', tenantId, scope],
    queryFn: () => loadReportsData(tenantId, t, scope),
    // كان يجلب كل البيانات المالية بلا شرط، والحماية تحدث فقط عند العرض
    // (canViewReports أدناه ~718) -- موظف بلا صلاحية reports.view يصل
    // لهذا المكوّن يحصل فعلياً على كل البيانات في حالة React/الشبكة حتى
    // لو ظهرت له شاشة "الوصول مرفوض" بعد ذلك.
    enabled: !!tenantId && enabled,
    staleTime: 30_000,
    ...lastKnownInitial<ReportsData>(tenantId, REPORTS_CACHE_KEY[scope]),
  });
}
