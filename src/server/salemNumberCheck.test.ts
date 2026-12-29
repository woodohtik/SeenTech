import { describe, it, expect } from 'vitest';
import { replyNumbers, allowedNumbers, unsupportedNumbers } from './salemNumberCheck';

// seen-salem-employee-task.md, phase 1 item 3: every number Salem says must
// come from what the tools returned (or what was said in the chat).
describe('replyNumbers', () => {
  it('reads plain numbers, numbers with commas and decimals', () => {
    expect(replyNumbers('اليوم 1,280 من 4 فواتير، والمتر بـ 45.5')).toEqual(['1280', '4', '45.5']);
  });

  it('reads Arabic-Indic digits too', () => {
    expect(replyNumbers('عندنا ٣ طلبات')).toEqual(['3']);
  });

  it('gives nothing when there is no number', () => {
    expect(replyNumbers('هلا والله، وش أقدر أسوي لك؟')).toEqual([]);
  });
});

describe('unsupportedNumbers', () => {
  const sales = { totalSales: 1280.75, totalRevenueCollected: 900, invoiceCount: 4, appliedStartDate: '2026-12-28', appliedEndDate: '2026-12-28' };

  it('passes numbers that are in the tool result', () => {
    const allowed = allowedNumbers([sales]);
    expect(unsupportedNumbers('اليوم 1,280.75 من 4 فواتير', allowed)).toEqual([]);
  });

  it('passes a value rounded to a whole number or one decimal', () => {
    const allowed = allowedNumbers([sales]);
    expect(unsupportedNumbers('اليوم 1,281 من 4 فواتير', allowed)).toEqual([]);
    expect(unsupportedNumbers('اليوم 1280.8', allowed)).toEqual([]);
  });

  it('flags a number the tools never returned', () => {
    const allowed = allowedNumbers([sales]);
    expect(unsupportedNumbers('اليوم 1,500 من 6 فواتير', allowed)).toEqual(['1500', '6']);
  });

  it('passes the parts of a date and of a time', () => {
    const allowed = allowedNumbers([{ delivery_date: '2026-12-05', at: '14:30' }]);
    expect(unsupportedNumbers('موعده 5 الساعة 2:30', allowed)).toEqual([]);
  });

  it('passes the count of a list and the sum of a field in it', () => {
    const orders = { orders: [
      { order_number: 1045, remaining_amount: 150 },
      { order_number: 1044, remaining_amount: 0 },
      { order_number: 1043, remaining_amount: 300.5 },
    ] };
    const allowed = allowedNumbers([orders]);
    expect(unsupportedNumbers('عندنا 3 طلبات، وباقي عليهم 450.5', allowed)).toEqual([]);
    expect(unsupportedNumbers('طلب 1045 وطلب 1043', allowed)).toEqual([]);
  });

  it('passes a negative change said without its sign', () => {
    const allowed = allowedNumbers([{ changeAmount: -200, changePercent: -12.5 }]);
    expect(unsupportedNumbers('نقصنا 200، يعني 12.5', allowed)).toEqual([]);
  });

  it('passes numbers the person wrote in the chat', () => {
    const allowed = allowedNumbers([], ['ضيف قماش ياباني المتر بـ 45 والطاقة 30']);
    expect(unsupportedNumbers('قماش ياباني، المتر بـ 45، والطاقة 30 ياردة', allowed)).toEqual([]);
  });

  it('flags a number in a reply that used no tool and nobody wrote', () => {
    const allowed = allowedNumbers([], ['كم بعنا اليوم؟']);
    expect(unsupportedNumbers('بعنا اليوم 2,340', allowed)).toEqual(['2340']);
  });

  it('reads numbers inside strings of the tool result', () => {
    const allowed = allowedNumbers([{ items: [{ name: 'كوري كحلي', current_quantity: '6.000', unit: 'ياردة' }] }]);
    expect(unsupportedNumbers('الكوري الكحلي باقي منه 6 ياردات', allowed)).toEqual([]);
  });
});
