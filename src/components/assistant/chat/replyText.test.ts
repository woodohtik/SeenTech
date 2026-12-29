import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { replyPlainText } from './replyText';

// seen-salem-employee-task.md, phase 1: no data list under Salem's reply any more -- he says the data in his
// words. So what is searched, copied and quoted is what the bubble shows: the search found «خالد» twice when
// the chat showed it once (golden 43), the second in the hidden list.
const t = ((k: string) => k) as unknown as TFunction;

describe('replyPlainText', () => {
  it('Salem\'s words only, not the tool\'s data the chat no longer shows', () => {
    const text = replyPlainText({
      role: 'assistant',
      content: 'عندك طلبين متأخرين، طلب 151 لأحمد وطلب 152 لخالد.',
      toolResults: [{ name: 'getPendingOrders', result: { count: 2, orders: [{ customer_name: 'أحمد', order_number: 151 }, { customer_name: 'خالد', order_number: 152 }] } }],
    }, t, 'ar');
    expect(text).toBe('عندك طلبين متأخرين، طلب 151 لأحمد وطلب 152 لخالد.');
  });

  it('yours: the words, or the file\'s name', () => {
    expect(replyPlainText({ role: 'user', content: 'وش رقم طلب أحمد؟' }, t, 'ar')).toBe('وش رقم طلب أحمد؟');
    expect(replyPlainText({ role: 'user', content: 'ملخص', attachment: { name: 'stock.xlsx', size: 10 } }, t, 'ar')).toBe('stock.xlsx');
  });
});
