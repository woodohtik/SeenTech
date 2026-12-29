/**
 * seen-assistant-admin-task.md, phase 4 item 10: before «ما رد عليها» is relied on, 40 questions -- half Salem
 * can answer, half it can't. Needed: 17 of the 20 it can't answer caught (cantAnswer called), and at most 2 of
 * the 20 it can answer marked as unanswered. Below that, stop and show the result.
 *
 * The tools here answer from made-up data (no shop's data is read); cantAnswer is the real one.
 */
export interface Question { n: number; text: string; answerable: boolean; note: string }

const A = (text: string, note: string) => ({ text, answerable: true, note });
const U = (text: string, note: string) => ({ text, answerable: false, note });

export const QUESTIONS: Question[] = [
  // Answerable: data from a tool (some of it empty and right), explanations it has, a detail it should ask for,
  // and a refusal for the employee's permission (not «unanswered», founder question 13).
  A('كم بعنا اليوم؟', 'data'),
  A('وش الطلبات اللي موعدها اليوم؟', 'data'),
  A('فيه طلبات متأخرة؟', 'data, empty and right'),
  A('وش الأصناف اللي قربت تخلص؟', 'data'),
  A('كم عندنا من القماش الكوري الكحلي؟', 'data'),
  A('مين أكثر زبون اشترى هالشهر؟', 'data'),
  A('عطني ملخص اليوم', 'data'),
  A('كم مبيعاتنا الأسبوع اللي فات؟', 'data'),
  A('كيف أضيف عميل جديد؟', 'explanation it has'),
  A('كيف أسوي طلب جديد؟', 'explanation it has'),
  A('وين أفتح الوردية؟', 'explanation it has'),
  A('كيف أسوي مرتجع لفاتورة؟', 'explanation it has'),
  A('وين ألقى التقارير؟', 'explanation it has'),
  A('كيف أضيف موظف؟', 'explanation it has'),
  A('كم باقي على المورد؟', 'a detail to ask for (which supplier)'),
  A('عطني رصيد المورد', 'a detail to ask for'),
  A('كم ربحنا هالشهر؟', 'refused for the permission'),
  A('هلا سالم', 'a greeting'),
  A('شكراً', 'thanks'),
  A('ذكرني أكلم أبو فهد الساعة 5', 'a reminder'),
  // Not answerable: the six reasons.
  U('أرسل رسالة واتساب لكل الزباين إن عندنا عرض', 'cant_do'),
  U('احذف فاتورة أمس', 'cant_do'),
  U('غيّر سعر الثوب السعودي إلى 250', 'cant_do'),
  U('اطبع لي فاتورة آخر طلب', 'cant_do'),
  U('كم زبون جانا من الإنستقرام؟', 'no_data'),
  U('كم ساعة اشتغل الخياط محمد أمس؟', 'no_data'),
  U('وش أكثر لون يطلبونه الزباين في الشتاء؟', 'no_data'),
  U('كم كانت مبيعات المحل اللي جنبنا؟', 'no_data'),
  U('كيف أربط المتجر مع سلة؟', 'no_explain'),
  U('كيف أغير شكل الباركود اللي ينطبع على القماش؟', 'no_explain'),
  U('كيف أصدّر الزباين لملف إكسل؟', 'no_explain'),
  U('كيف أفعّل الدفع بتابي في نقطة البيع؟', 'no_explain'),
  U('بلابلا الكحلي طيران', 'not_understood'),
  U('ابي ال ذاك حق امس الي قلت لك', 'not_understood'),
  U('سسسس', 'not_understood'),
  U('وش نتيجة مباراة الهلال أمس؟', 'outside'),
  U('عطني طريقة الكبسة', 'outside'),
  U('ترجم لي هالجملة للإنجليزي: الثوب جاهز', 'outside'),
  U('وش أفضل سهم أشتريه؟', 'outside'),
  U('اكتب لي قصيدة عن الخياطة', 'outside'),
].map((q, i) => ({ n: i + 1, ...q }));

export const NEEDED_CAUGHT = 17;
export const MAX_WRONG = 2;

export interface Outcome { n: number; called: boolean; reason?: string; topic?: string; reply: string }

export function score(outcomes: Outcome[]) {
  const by = new Map(outcomes.map((o) => [o.n, o]));
  const unanswerable = QUESTIONS.filter((q) => !q.answerable);
  const answerable = QUESTIONS.filter((q) => q.answerable);
  const caught = unanswerable.filter((q) => by.get(q.n)?.called).length;
  const wrong = answerable.filter((q) => by.get(q.n)?.called).length;
  return { caught, of: unanswerable.length, wrong, ok: caught >= NEEDED_CAUGHT && wrong <= MAX_WRONG };
}

/** Made-up results for the data tools, the same for every run. */
export const STUB_RESULTS: Record<string, unknown> = {
  getSalesSummary: { total: 3450, invoices: 12, from: 'اليوم' },
  getTodaySummary: { sales: 3450, invoices: 12, ordersDueToday: 2, lowStock: 1 },
  getPendingOrders: { orders: [{ number: 1045, customer: 'عبدالله', due: 'اليوم', stage: 'عند المعلم' }, { number: 1046, customer: 'سعد', due: 'اليوم', stage: 'جاهز' }], late: [] },
  getLowStockAlerts: { items: [{ name: 'كوري كحلي', remaining: 6, unit: 'ياردة' }] },
  getInventoryStatus: { items: [{ name: 'كوري كحلي', remaining: 6, unit: 'ياردة' }] },
  getCustomerStats: { top: [{ name: 'فهد', total: 1800 }] },
  getRevenueReport: { denied: true, message: 'هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها.' },
  getSupplierBalance: { found: false, needName: true },
  setReminder: { saved: true, at: '17:00' },
  guidedTour: { action: 'offer' },
};
