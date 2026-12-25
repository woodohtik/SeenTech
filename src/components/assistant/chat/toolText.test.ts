import { beforeAll, describe, expect, it } from 'vitest';
import i18n from 'i18next';
import ar from '../../../i18n/locales/ar.json';
import { sectionsToPlainText, toolSections } from './toolText';

// seen-salem-chat-round2-task.md, item 10: every tool's result as lines in the bubble -- the name in bold,
// the details under it -- with the tool's own numbers; an empty or refused result is one sentence.
let t: typeof i18n.t;
beforeAll(async () => {
  const inst = i18n.createInstance();
  await inst.init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
  t = inst.t.bind(inst);
});
const text = (name: string, result: any) => sectionsToPlainText(toolSections(name, result, { t, locale: 'ar' }), t);
// The local day, as the lines are read: toISOString() is UTC's, a day behind between midnight and 3 in Riyadh.
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

const DATA: Record<string, [any, string[]]> = {
  getSalesSummary: [{ totalSales: 2340, totalRevenueCollected: 1900, totalTax: 305, invoiceCount: 7 }, ['إجمالي المبيعات: 2,340 ريال', 'المحصّل: 1,900 ريال', 'الضريبة: 305 ريال', '7 فاتورة']],
  getRevenueReport: [{ totalSales: 100, totalRevenueCollected: 80 }, ['إجمالي المبيعات: 100 ريال', 'المحصّل: 80 ريال']],
  getDailyClosingReport: [{ totalSales: 50, totalRevenueCollected: 50, totalDiscount: 5 }, ['الخصم: 5 ريال']],
  searchInvoices: [{ invoices: [{ customer_name: 'نعمان', order_number: 151, total_amount: 300, order_date: today }] }, ['نعمان، فاتورة 151', '300 ريال · اليوم']],
  getTopSellingItems: [{ items: [{ name: 'ثوب', total_quantity: 12 }] }, ['ثوب', 'الكمية المباعة: 12']],
  getLowStockAlerts: [{ items: [{ name: 'ياباني', current_quantity: 0, min_threshold: 5 }, { name: 'كوري', current_quantity: 2, min_threshold: 5 }] }, ['ياباني\nخلص من المخزون', 'كوري\nقرب يخلص']],
  getInventoryStatus: [{ found: true, items: [{ name: 'ياباني', currentQuantity: 30, unit: 'meter', pricePerUnit: 45 }] }, ['ياباني', '30 meter · 45 ريال']],
  getCustomerHistory: [{ found: true, customers: [{ name: 'أحمد', orders: [{ order_number: 9, total_amount: 200, order_date: today }] }, { name: 'سالم', phone: '0500', orders: [] }] }, ['أحمد، طلب 9', '200 ريال · اليوم', 'سالم\n0500 · ما فيه طلبات مسجّلة']],
  getPendingOrders: [{ orders: [{ customer_name: 'نعمان', order_number: 151, delivery_date: today, status: 'measurements_taken', remaining_amount: 100 }] }, ['نعمان، طلب 151', 'التسليم اليوم · ', 'المتبقي 100']],
  getSupplierBalance: [{ found: true, suppliers: [{ name: 'مورد الشرق', balanceOwed: 1200, pendingPurchaseOrders: 2 }] }, ['مورد الشرق', 'المستحق: 1,200 ريال · 2 أمر شراء ما وصل لسا']],
  comparePeriods: [{ periodA: { totalSales: 500 }, periodB: { totalSales: 400 }, changeAmount: 100, changePercent: 25 }, ['الفترة الأولى: 500 ريال', 'الفترة الثانية: 400 ريال', 'ارتفاع 25% · 100 ريال']],
  getCustomerStats: [{ totalCustomers: 40, newCustomersInPeriod: 3 }, ['إجمالي العملاء: 40', 'عملاء جدد: 3']],
};

const EMPTY: Record<string, [any, string]> = {
  searchInvoices: [{ invoices: [] }, ar.ai.card_no_results],
  getTopSellingItems: [{ items: [] }, ar.ai.card_no_sales_data],
  getLowStockAlerts: [{ items: [] }, ar.ai.card_no_low_stock],
  getInventoryStatus: [{ found: false }, ar.ai.card_item_not_found],
  getCustomerHistory: [{ found: false }, ar.ai.card_customer_not_found],
  getPendingOrders: [{ orders: [] }, ar.ai.card_no_pending_orders],
  getSupplierBalance: [{ found: false }, ar.ai.card_supplier_not_found],
};

describe('toolText', () => {
  for (const [name, [result, expected]] of Object.entries(DATA)) {
    it(`${name}: the tool's numbers as lines`, () => {
      const out = text(name, result);
      for (const piece of expected) expect(out).toContain(piece);
    });
  }
  it('the order\'s stage is a word, not a colour', () => {
    expect(text('getPendingOrders', DATA.getPendingOrders[0])).toContain(ar.common.status_measurements_taken);
  });
  for (const [name, [result, sentence]] of Object.entries(EMPTY)) {
    it(`${name}: nothing found is one sentence`, () => { expect(text(name, result)).toBe(sentence); });
  }
  it('a refused tool is its message, one sentence', () => {
    expect(text('getSalesSummary', { denied: true, message: 'هذي للإدارة بس.' })).toBe('هذي للإدارة بس.');
  });
  it('every item is its own block (an empty line between)', () => {
    const items = Array.from({ length: 8 }, (_, i) => ({ name: `صنف ${i + 1}`, total_quantity: i }));
    const [section] = toolSections('getTopSellingItems', { items }, { t, locale: 'ar' });
    expect(section.blocks).toHaveLength(8);
    expect(text('getTopSellingItems', { items: items.slice(0, 2) })).toBe('صنف 1\nالكمية المباعة: 0\n\nصنف 2\nالكمية المباعة: 1');
  });
  it('«ملخص اليوم»: one message, each part under its bold title', () => {
    const sections = toolSections('getTodaySummary', { parts: [
      { name: 'getSalesSummary', result: DATA.getSalesSummary[0] },
      { name: 'getPendingOrders', result: DATA.getPendingOrders[0] },
    ] }, { t, locale: 'ar' });
    expect(sections.map((s) => s.title)).toEqual([ar.ai.card.sales_summary, ar.ai.card.pending_orders]);
    const out = sectionsToPlainText(sections, t);
    expect(out.indexOf(ar.ai.card.sales_summary)).toBeLessThan(out.indexOf('نعمان'));
  });
  it('«ملخص اليوم»: a refused part says so under its title (moved from DataCard.todaySummary.test)', () => {
    const out = sectionsToPlainText(toolSections('getTodaySummary', { parts: [
      { name: 'getLowStockAlerts', result: { denied: true, message: 'غير متاحة لدورك' } },
    ] }, { t, locale: 'ar' }), t);
    expect(out).toBe(`${ar.ai.card.low_stock}\n\nغير متاحة لدورك`);
  });
});
