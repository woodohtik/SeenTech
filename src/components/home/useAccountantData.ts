import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { readTenantRow } from '../../lib/tenantRow';
import { resolveTailoringTax } from '../../utils/tailoringOrder';
import { computeVatSummary, ratePercent } from '../../utils/vatReport';
import { nextVatReturn, type VatReturnDue } from '../../utils/vatReturnDeadline';
import { flagShiftDifferences, monthRange, quarterRange } from '../../utils/accountantReadings';
import type { TodayMoney } from './useHomeData';
import { loadMoneyReadings, monthToDate, riyadhDate, toMoney, type Aging } from './moneyReadings';

/**
 * The accountant's «الرئيسية» data (seen-reports-by-role-study.md, section
 * 3.3, phase 3): money only. Read under the caller's policies.
 */

export interface AccountantData {
  today: TodayMoney;
  month: TodayMoney;
  shifts: ReturnType<typeof flagShiftDifferences>;
  vat: { due: VatReturnDue; netVatDue: number; enabled: boolean };
  aging: Aging;
  supplierDues: number;
  commissions: { total: number; byTailor: Array<{ name: string; amount: number }> };
  returns: { count: number; amount: number };
}

const num = (v: unknown) => Number(v) || 0;
const pick = ({ netSales, collected }: TodayMoney): TodayMoney => ({ netSales, collected });

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function loadAccountantData(tenantId: string, now = new Date()): Promise<AccountantData> {
  // The money (today, the month, what is owed) is counted in the database (phase 5b).
  const day = riyadhDate(now);
  const mtd = monthToDate(now);
  const month = monthRange(now);
  const due = nextVatReturn(now);
  const quarter = quarterRange(due.year, due.quarter);

  const [todayRaw, monthRaw, shiftRows, qOrders, qReturns, qPurchases, tenant, suppliers, commissionRows, staff, monthReturns] = await Promise.all([
    loadMoneyReadings(day, day),
    loadMoneyReadings(mtd.from, mtd.to),
    rows<any>(supabase.from('shifts').select('id, staff_name, end_time, discrepancy').eq('tenant_id', tenantId).eq('status', 'closed').order('end_time', { ascending: false }).limit(7)),
    rows<any>(supabase.from('orders').select('id, tax_amount, tax_rate').eq('tenant_id', tenantId).neq('status', 'cancelled').gte('order_date', quarter.from).lt('order_date', quarter.to)),
    rows<any>(supabase.from('sales_returns').select('refunded_amount, total_amount, order_id').eq('tenant_id', tenantId).gte('returned_at', quarter.from).lt('returned_at', quarter.to)),
    rows<any>(supabase.from('purchase_orders').select('total_amount').eq('tenant_id', tenantId).eq('status', 'received').gte('order_date', quarter.from).lt('order_date', quarter.to)),
    readTenantRow(tenantId),
    rows<any>(supabase.from('suppliers').select('balance').eq('tenant_id', tenantId).eq('is_active', true)),
    rows<any>(supabase.from('orders').select('assigned_tailor_id, calculated_commission').eq('tenant_id', tenantId).gte('commission_at', month.from).lt('commission_at', month.to)),
    rows<any>(supabase.from('staff').select('id, name').eq('tenant_id', tenantId)),
    rows<any>(supabase.from('sales_returns').select('total_amount').eq('tenant_id', tenantId).gte('returned_at', month.from).lt('returned_at', month.to)),
  ]);

  // The VAT of the coming return's quarter, as the reports' tax tab works it out (utils/vatReport).
  const tax = resolveTailoringTax(tenant.data);
  const orderTaxRate = new Map<string, number | string | null>();
  for (const o of qOrders) orderTaxRate.set(o.id, ratePercent(o.tax_rate) === 0 && num(o.tax_amount) > 0 ? null : o.tax_rate);
  const vat = computeVatSummary({
    outputTaxOnSales: qOrders.reduce((s, o) => s + num(o.tax_amount), 0),
    refunds: qReturns,
    orderTaxRate,
    purchasesTotal: qPurchases.reduce((s, p) => s + num(p.total_amount), 0),
    purchaseReturnsTotal: 0,
    tax,
  });

  const names = new Map<string, string>(staff.map((s: any) => [s.id, s.name]));
  const byTailor = new Map<string, number>();
  for (const c of commissionRows) {
    if (!c.assigned_tailor_id) continue;
    byTailor.set(c.assigned_tailor_id, (byTailor.get(c.assigned_tailor_id) || 0) + num(c.calculated_commission));
  }

  return {
    today: pick(toMoney(todayRaw)),
    month: pick(toMoney(monthRaw)),
    shifts: flagShiftDifferences(shiftRows),
    vat: { due, netVatDue: vat.netVatDue, enabled: tax.enabled },
    aging: toMoney(monthRaw).aging,
    supplierDues: suppliers.reduce((s, x) => s + num(x.balance), 0),
    commissions: {
      total: [...byTailor.values()].reduce((s, v) => s + v, 0),
      byTailor: [...byTailor.entries()].map(([id, amount]) => ({ name: names.get(id) ?? '', amount })).filter((x) => x.amount !== 0).sort((a, b) => b.amount - a.amount),
    },
    returns: { count: monthReturns.length, amount: monthReturns.reduce((s, r) => s + num(r.total_amount), 0) },
  };
}

export function useAccountantData(tenantId: string) {
  return useQuery({ queryKey: ['home_accountant', tenantId], enabled: !!tenantId, staleTime: 60_000, queryFn: () => loadAccountantData(tenantId) });
}
