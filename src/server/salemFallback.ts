// seen-salem-employee-task.md, phase 1 item 3: when the model's numbers do not
// match the data twice, Salem says one of these instead. Filled only from the
// tool results, so every number in them is right; written the way the task's
// language rules ask (short lines, no lists, «عندنا»).

type ToolResult = { name: string; result: any };

const GENERAL = 'ما قدرت أتأكد من الأرقام الحين، اسألني مرة ثانية';
const DENIED = 'هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها';

const WORDS = {
  order: { one: 'طلب واحد', two: 'طلبين', few: 'طلبات', many: 'طلب' },
  invoice: { one: 'فاتورة وحدة', two: 'فاتورتين', few: 'فواتير', many: 'فاتورة' },
  item: { one: 'صنف واحد', two: 'صنفين', few: 'أصناف', many: 'صنف' },
  customer: { one: 'زبون واحد', two: 'زبونين', few: 'زباين', many: 'زبون' },
} as const;

/** "طلب واحد", "طلبين", "3 طلبات", "11 طلب". */
export function countWord(n: number, kind: keyof typeof WORDS): string {
  const w = WORDS[kind];
  if (n === 1) return w.one;
  if (n === 2) return w.two;
  if (n >= 3 && n <= 10) return `${n} ${w.few}`;
  return `${n} ${w.many}`;
}

const money = (v: unknown) => Number(Number(v || 0).toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 });
const num = (v: unknown) => Number(v || 0);

function sales(r: any, today: string): string {
  const isToday = r.appliedStartDate === today && r.appliedEndDate === today;
  const when = isToday ? 'اليوم' : 'في الفترة اللي طلبتها';
  if (!num(r.invoiceCount)) return isToday ? 'اليوم ما دخلت فواتير للحين' : 'ما فيه فواتير في الفترة اللي طلبتها';
  return `${when} دخل ${money(r.totalSales)} من ${countWord(num(r.invoiceCount), 'invoice')}`;
}

function pending(r: any, today: string): string {
  const orders: any[] = r.orders || [];
  const count = num(r.count ?? orders.length);
  if (!count) return 'ما عندنا طلبات شغالة';
  const late = orders.filter((o) => o.delivery_date && String(o.delivery_date).slice(0, 10) < today).length;
  const first = `عندنا ${countWord(count, 'order')} شغالة`;
  return late ? `${first}\n\n${countWord(late, 'order')} منها فات موعده` : first;
}

function lowStock(r: any): string {
  const items: any[] = r.items || [];
  if (!items.length) return 'ما فيه شي قرب يخلص';
  const head = items.length === 1 ? 'صنف واحد قرب يخلص' : `${countWord(items.length, 'item')} قربوا يخلصون`;
  const a = items[0];
  return `${head}\n\n${a.name} باقي منه ${num(a.current_quantity)}${a.unit ? ` ${a.unit}` : ''}`;
}

function one(t: ToolResult, today: string): string | null {
  const r = t.result;
  if (!r || typeof r !== 'object') return null;
  if (r.denied) return DENIED;
  switch (t.name) {
    case 'getSalesSummary': return sales(r, today);
    case 'getPendingOrders': return pending(r, today);
    case 'getLowStockAlerts': return lowStock(r);
    case 'getTodaySummary': {
      const parts = (r.parts || []).map((p: any) => one(p, today)).filter(Boolean);
      return parts.length ? parts.join('\n\n') : null;
    }
    case 'searchInvoices':
      return num(r.count) ? `لقيت ${countWord(num(r.count), 'invoice')}` : 'ما لقيت فواتير بهذا';
    case 'getCustomerHistory': {
      const c = r.found && r.customers?.[0];
      if (!c) return 'ما لقيت زبون بهالاسم';
      const n = (c.orders || []).length;
      return n ? `${c.name} له ${countWord(n, 'order')} عندنا` : `${c.name} ما له طلبات عندنا`;
    }
    case 'getInventoryStatus': {
      const i = r.found && r.items?.[0];
      if (!i) return 'ما لقيت صنف بهالاسم';
      return `${i.name} باقي منه ${num(i.currentQuantity)}${i.unit ? ` ${i.unit}` : ''}`;
    }
    case 'getSupplierBalance': {
      const s = r.found && r.suppliers?.[0];
      if (!s) return 'ما لقيت مورد بهالاسم';
      return num(s.balanceOwed) ? `${s.name} له علينا ${money(s.balanceOwed)}` : `${s.name} ما له علينا شي`;
    }
    case 'getCustomerStats': {
      const total = `عندنا ${countWord(num(r.totalCustomers), 'customer')}`;
      return typeof r.newCustomersInPeriod === 'number' && r.newCustomersInPeriod > 0
        ? `${total}\n\nمنهم ${countWord(r.newCustomersInPeriod, 'customer')} جدد في الفترة اللي طلبتها`
        : total;
    }
    case 'getTopSellingItems': {
      const i = r.items?.[0];
      return i ? `أكثر شي انباع ${i.name}` : 'ما فيه مبيعات في الفترة اللي طلبتها';
    }
    case 'comparePeriods':
      return `الفترة الأولى دخل فيها ${money(r.periodA?.totalSales)}، والثانية ${money(r.periodB?.totalSales)}`;
    default:
      return null;
  }
}

/** The ready text for this turn's tool results (today in the shop's time, YYYY-MM-DD). */
export function fallbackReply(toolResults: ToolResult[], today: string): string {
  const parts = toolResults.map((t) => one(t, today)).filter((p): p is string => Boolean(p));
  return parts.length ? parts.join('\n\n') : GENERAL;
}

export const SALEM_FALLBACK_GENERAL = GENERAL;
