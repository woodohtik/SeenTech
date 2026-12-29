import { describe, it, expect, vi } from 'vitest';
import { polishSalemReply } from './salemPolish';

vi.mock('./logger.ts', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// seen-salem-employee-task.md, phase 1 items 2 and 3: clean, check the
// numbers, one more try, then the ready text from the data.
const TODAY = '2026-12-28';
const sales = { name: 'getSalesSummary', result: { totalSales: 1280, invoiceCount: 4, appliedStartDate: TODAY, appliedEndDate: TODAY } };

describe('polishSalemReply', () => {
  it('a clean reply with the right numbers goes out cleaned, without a second try', async () => {
    const retry = vi.fn();
    const out = await polishSalemReply({ text: '**اليوم 1,280 من 4 فواتير**', toolResults: [sales], chatTexts: [], today: TODAY, retry });
    expect(out).toEqual({ text: 'اليوم 1,280 من 4 فواتير', outcome: 'ok' });
    expect(retry).not.toHaveBeenCalled();
  });

  it('a wrong number gets one more try, told which numbers were wrong', async () => {
    const retry = vi.fn(async (_note: string) => 'اليوم 1,280 من 4 فواتير');
    const out = await polishSalemReply({ text: 'اليوم 1,500 من 4 فواتير', toolResults: [sales], chatTexts: [], today: TODAY, retry });
    expect(out).toEqual({ text: 'اليوم 1,280 من 4 فواتير', outcome: 'retried' });
    expect(retry).toHaveBeenCalledTimes(1);
    expect(retry.mock.calls[0][0]).toContain('1500');
  });

  it('wrong again: the ready text from the data', async () => {
    const retry = vi.fn(async () => 'اليوم 1,600 من 5 فواتير');
    const out = await polishSalemReply({ text: 'اليوم 1,500', toolResults: [sales], chatTexts: [], today: TODAY, retry });
    expect(out).toEqual({ text: 'اليوم دخل 1,280 من 4 فواتير', outcome: 'fallback' });
  });

  it('a second try that fails to run: the ready text', async () => {
    const retry = vi.fn(async () => { throw new Error('provider down'); });
    const out = await polishSalemReply({ text: 'اليوم 1,500', toolResults: [sales], chatTexts: [], today: TODAY, retry });
    expect(out.outcome).toBe('fallback');
    expect(out.text).toBe('اليوم دخل 1,280 من 4 فواتير');
  });

  it('a reply with no words after a data tool: the ready text', async () => {
    const out = await polishSalemReply({ text: '', toolResults: [sales], chatTexts: [], today: TODAY, retry: vi.fn() });
    expect(out).toEqual({ text: 'اليوم دخل 1,280 من 4 فواتير', outcome: 'fallback' });
  });

  it('a reply with no words and no data stays empty (a draft or a tour speaks for itself)', async () => {
    const out = await polishSalemReply({ text: '', toolResults: [{ name: 'guidedTour', result: { topic: 'customers', action: 'start' } }], chatTexts: [], today: TODAY, retry: vi.fn() });
    expect(out).toEqual({ text: '', outcome: 'ok' });
  });

  it('a number the person wrote is fine without any tool', async () => {
    const out = await polishSalemReply({ text: 'تمام، المتر بـ 45', toolResults: [], chatTexts: ['السعر 45'], today: TODAY, retry: vi.fn() });
    expect(out.outcome).toBe('ok');
  });

  it('an invented number with no tool at all: one more try, then the general line', async () => {
    const retry = vi.fn(async () => 'بعنا 2,000');
    const out = await polishSalemReply({ text: 'بعنا اليوم 2,340', toolResults: [], chatTexts: ['كم بعنا؟'], today: TODAY, retry });
    expect(out).toEqual({ text: 'ما قدرت أتأكد من الأرقام الحين، اسألني مرة ثانية', outcome: 'fallback' });
  });

  it('numbers in the instructions (today, the time) are fine', async () => {
    const out = await polishSalemReply({ text: 'اليوم 28 ديسمبر', toolResults: [], chatTexts: [], instructionText: 'تاريخ اليوم 2026-12-28', today: TODAY, retry: vi.fn() });
    expect(out.outcome).toBe('ok');
  });
});

// seen-salem-employee-task.md, phase 1, from the 40 questions on staging: the second try may fetch the data.
describe('polishSalemReply: a second try that called a tool', () => {
  it('its tool results count as a source', async () => {
    const retry = vi.fn(async () => ({ text: 'عندنا 54 زبون', toolResults: [{ name: 'getCustomerStats', result: { totalCustomers: 54 } }] }));
    const out = await polishSalemReply({ text: 'عندنا 3 زباين', toolResults: [], chatTexts: ['كم زبون عندنا؟'], today: TODAY, retry });
    expect(out).toEqual({ text: 'عندنا 54 زبون', outcome: 'retried' });
  });

  it('still wrong: the ready text from its data', async () => {
    const retry = vi.fn(async () => ({ text: 'عندنا 60 زبون', toolResults: [{ name: 'getCustomerStats', result: { totalCustomers: 54, newCustomersInPeriod: null } }] }));
    const out = await polishSalemReply({ text: 'عندنا 3 زباين', toolResults: [], chatTexts: ['كم زبون عندنا؟'], today: TODAY, retry });
    expect(out).toEqual({ text: 'عندنا 54 زبون', outcome: 'fallback' });
  });
});

// seen-salem-employee-task.md, phase 1, from the 40 questions on staging: the owner asked for the tax,
// no tool covers it, and Salem said it was not allowed for him.
describe('polishSalemReply: «ما تطلع لك» with no tool that refused', () => {
  it('becomes «ما عندي خبر عنها»', async () => {
    const out = await polishSalemReply({ text: 'هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها', toolResults: [], chatTexts: ['كم الضريبة هالشهر؟'], today: TODAY, retry: vi.fn() });
    expect(out.text).toBe('هذي ما عندي خبر عنها، تلقاها في صفحتها بالنظام');
  });

  it('stays when a tool really refused', async () => {
    const out = await polishSalemReply({ text: 'هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها', toolResults: [{ name: 'getRevenueReport', result: { denied: true } }], chatTexts: ['كم الإيراد؟'], today: TODAY, retry: vi.fn() });
    expect(out.text).toBe('هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها');
  });
});
