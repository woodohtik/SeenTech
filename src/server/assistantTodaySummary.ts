// What three of the assistant's tools do -- today's sales, the orders in
// progress, the items running low -- moved here from assistantTools.ts
// unchanged, so «ملخص اليوم» (getTodaySummary) runs the very same code for
// all three at once (seen-assistant-speed-task.md, phase 3 item 5).
import { supabaseAdmin } from './supabase-admin.ts';
import { shopToday } from './assistantContext.ts';
import { clampDateRange } from './assistantToolInput.ts';
import { branchMatch } from './assistantBranch.ts';
import { hasOperationalPermission, logToolCall, type AssistantToolContext } from './assistantToolGuard.ts';

export const DENIED_ROLE_MESSAGE = 'هذه البيانات غير متاحة لدورك الحالي. يرجى التواصل مع صاحب المحل أو المدير للاطلاع عليها.';

type Branch = string | null;

export async function salesSummary(ctx: AssistantToolContext, branch: Branch, startDate: string, endDate: string) {
  let start: string; let end: string;
  if (!(await hasOperationalPermission(ctx, 'reports.financial'))) {
    // Cashier وأي دور تشغيلي آخر غير إداري: اليوم الحالي فقط بغض النظر
    // عمّا طُلب — يُطبَّق قبل أي تحقق من صحة النطاق المُدخَل، حتى لا
    // يفشل الطلب بخطأ "نطاق طويل جداً" بدل أن يُقيَّد بصمت لليوم الحالي.
    start = shopToday();
    end = shopToday();
  } else {
    ({ start, end } = clampDateRange(startDate, endDate));
  }
  await logToolCall(ctx, 'getSalesSummary', { startDate: start, endDate: end }, false);
  const { data, error } = await supabaseAdmin.rpc('assistant_get_sales_summary', {
    p_tenant_id: ctx.tenantId, p_start: start, p_end: end, p_branch_id: branch,
  });
  if (error) throw new Error(error.message);
  return { ...data, appliedStartDate: start, appliedEndDate: end };
}

export async function pendingOrders(ctx: AssistantToolContext, branch: Branch) {
  if (!(await hasOperationalPermission(ctx, 'orders.view'))) {
    await logToolCall(ctx, 'getPendingOrders', {}, true, 'insufficient_permission');
    return { denied: true, message: DENIED_ROLE_MESSAGE };
  }
  await logToolCall(ctx, 'getPendingOrders', {}, false);
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('order_number, customer_name, status, delivery_date, total_amount, remaining_amount')
    .eq('tenant_id', ctx.tenantId)
    .neq('is_test', true)
    .match(branchMatch(branch))
    .not('status', 'in', '(delivered,cancelled)')
    .order('delivery_date', { ascending: true })
    .limit(50);
  if (error) throw new Error(error.message);
  return { count: data?.length || 0, orders: data || [] };
}

export async function lowStockAlerts(ctx: AssistantToolContext) {
  if (!(await hasOperationalPermission(ctx, 'inventory.view'))) {
    await logToolCall(ctx, 'getLowStockAlerts', {}, true, 'insufficient_permission');
    return { denied: true, message: DENIED_ROLE_MESSAGE };
  }
  await logToolCall(ctx, 'getLowStockAlerts', {}, false);
  const { data, error } = await supabaseAdmin.rpc('assistant_get_low_stock_alerts', {
    p_tenant_id: ctx.tenantId, p_limit: 50,
  });
  if (error) throw new Error(error.message);
  return { count: (data || []).length, items: data || [] };
}

export const TODAY_SUMMARY_DESCRIPTION =
  'ملخص اليوم في استدعاء واحد: مبيعات اليوم، والطلبات الجارية (ومنها المتأخرة عن موعد التسليم)، والأصناف القريبة من النفاد. ' +
  'استخدمها بدل استدعاء getSalesSummary وgetPendingOrders وgetLowStockAlerts واحدة بعد الثانية، عند سؤال عام عن اليوم أو عن اثنين منها أو أكثر. ' +
  'كل جزء يتبع صلاحية أداته؛ الجزء المرفوض يرجع denied، والجزء اللي تعذّرت قراءته يُذكر في failedParts.';

/** «ملخص اليوم»: the three parts together; a part that fails is named in failedParts, not thrown. */
export async function todaySummary(ctx: AssistantToolContext, branch: Branch) {
  await logToolCall(ctx, 'getTodaySummary', {}, false);
  const today = shopToday();
  const parts = [
    { name: 'getSalesSummary', run: () => salesSummary(ctx, branch, today, today) },
    { name: 'getPendingOrders', run: () => pendingOrders(ctx, branch) },
    { name: 'getLowStockAlerts', run: () => lowStockAlerts(ctx) },
  ];
  const settled = await Promise.allSettled(parts.map((p) => p.run()));
  return {
    date: today,
    parts: parts.flatMap((p, i) => {
      const r = settled[i];
      return r.status === 'fulfilled' ? [{ name: p.name, result: r.value as any }] : [];
    }),
    failedParts: parts.filter((_, i) => settled[i].status === 'rejected').map((p) => p.name),
  };
}
