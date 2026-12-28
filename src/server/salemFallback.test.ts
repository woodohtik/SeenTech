import { describe, it, expect } from 'vitest';
import { fallbackReply, countWord } from './salemFallback';
import { cleanSalemReply } from './salemReplyGuard';
import { allowedNumbers, unsupportedNumbers } from './salemNumberCheck';

// seen-salem-employee-task.md, phase 1 item 3: when the model's numbers do not
// match twice, Salem says a ready text filled from the tool's data.
const tr = (name: string, result: unknown) => ({ name, result });
const TODAY = '2026-12-28';

describe('countWord', () => {
  it('says one, two, a few and many the way people say them', () => {
    expect(countWord(1, 'order')).toBe('طلب واحد');
    expect(countWord(2, 'order')).toBe('طلبين');
    expect(countWord(3, 'order')).toBe('3 طلبات');
    expect(countWord(11, 'order')).toBe('11 طلب');
    expect(countWord(2, 'invoice')).toBe('فاتورتين');
    expect(countWord(4, 'invoice')).toBe('4 فواتير');
    expect(countWord(12, 'invoice')).toBe('12 فاتورة');
  });
});

describe('fallbackReply', () => {
  it('today\'s sales', () => {
    const text = fallbackReply([tr('getSalesSummary', { totalSales: 1280, invoiceCount: 4, appliedStartDate: TODAY, appliedEndDate: TODAY })], TODAY);
    expect(text).toBe('اليوم دخل 1,280 من 4 فواتير');
  });

  it('a day with no invoices does not say «دخل 0»', () => {
    const text = fallbackReply([tr('getSalesSummary', { totalSales: 0, invoiceCount: 0, appliedStartDate: TODAY, appliedEndDate: TODAY })], TODAY);
    expect(text).toBe('اليوم ما دخلت فواتير للحين');
  });

  it('the orders in progress, with how many are late', () => {
    const text = fallbackReply([tr('getPendingOrders', { count: 3, orders: [
      { order_number: 1045, delivery_date: '2026-12-27' },
      { order_number: 1044, delivery_date: TODAY },
      { order_number: 1043, delivery_date: '2026-12-31' },
    ] })], TODAY);
    expect(text).toBe('عندنا 3 طلبات شغالة\n\nطلب واحد منها فات موعده');
  });

  it('the items running low', () => {
    const text = fallbackReply([tr('getLowStockAlerts', { count: 2, items: [
      { name: 'كوري كحلي', current_quantity: 6, unit: 'ياردة' },
      { name: 'أزرار صدف', current_quantity: 40, unit: 'حبة' },
    ] })], TODAY);
    expect(text).toBe('صنفين قربوا يخلصون\n\nكوري كحلي باقي منه 6 ياردة');
  });

  it('today\'s summary puts each part in its own message', () => {
    const text = fallbackReply([tr('getTodaySummary', { date: TODAY, failedParts: [], parts: [
      { name: 'getSalesSummary', result: { totalSales: 960, invoiceCount: 3, appliedStartDate: TODAY, appliedEndDate: TODAY } },
      { name: 'getPendingOrders', result: { count: 0, orders: [] } },
    ] })], TODAY);
    expect(text).toBe('اليوم دخل 960 من 3 فواتير\n\nما عندنا طلبات شغالة');
  });

  it('a refused part says it is not for this role, without a number', () => {
    const text = fallbackReply([tr('getSalesSummary', { denied: true, message: 'x' })], TODAY);
    expect(text).toBe('هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها');
  });

  it('a tool it has no text for gives the general line', () => {
    expect(fallbackReply([tr('somethingNew', { a: 1 })], TODAY)).toBe('ما قدرت أتأكد من الأرقام الحين، اسألني مرة ثانية');
    expect(fallbackReply([], TODAY)).toBe('ما قدرت أتأكد من الأرقام الحين، اسألني مرة ثانية');
  });

  it('every ready text passes the guard and the number check unchanged', () => {
    const cases = [
      [tr('getSalesSummary', { totalSales: 4350.5, invoiceCount: 12, appliedStartDate: '2026-12-01', appliedEndDate: TODAY })],
      [tr('getPendingOrders', { count: 1, orders: [{ order_number: 1045, delivery_date: '2026-12-20' }] })],
      [tr('searchInvoices', { count: 5, invoices: [] })],
      [tr('getCustomerHistory', { found: true, customers: [{ name: 'سعد', orders: [{}, {}] }] })],
      [tr('getInventoryStatus', { found: true, items: [{ name: 'ياباني أبيض', currentQuantity: 30, unit: 'ياردة' }] })],
      [tr('getSupplierBalance', { found: true, suppliers: [{ name: 'مورد الشرق', balanceOwed: 2500 }] })],
      [tr('getCustomerStats', { totalCustomers: 120, newCustomersInPeriod: 7 })],
      [tr('getTopSellingItems', { items: [{ name: 'ثوب سادة', total_quantity: 14 }] })],
      [tr('comparePeriods', { periodA: { totalSales: 5000 }, periodB: { totalSales: 4000 }, changeAmount: 1000, changePercent: 25 })],
    ];
    for (const results of cases) {
      const text = fallbackReply(results, TODAY);
      expect(cleanSalemReply(text)).toBe(text);
      expect(unsupportedNumbers(text, allowedNumbers(results.map((r) => r.result), [TODAY]))).toEqual([]);
    }
  });
});
