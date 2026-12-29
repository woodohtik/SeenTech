import { describe, it, expect } from 'vitest';
import {
  totals, daily, topShops, shopTable, forecast, priceOn, breakdown, billCheck, calculator, periodRange, cellSafe, exportRows, voiceEstimatePerMessage, upcomingPrices, topicOf, topics,
  type UsageRow, type Price,
} from './analyticsMath';

// seen-assistant-admin-task.md, phase 2: every number the assistant centre shows comes from the day's totals the
// database keeps (assistant_usage_rollup), the same lines the Excel file gets (criterion 4).

const row = (o: Partial<UsageRow>): UsageRow => ({
  day: '2026-12-29', tenant_id: 't1', tenant_name: 'ثوب الديرة', kind: 'chat', channel: 'app', provider: 'gemini', model: 'gemini-3.5-flash-lite',
  calls: 1, failed_calls: 0, unpriced_calls: 0, input_tokens: 0, cached_tokens: 0, audio_tokens: 0, output_tokens: 0, reasoning_tokens: 0,
  audio_seconds: 0, cost_usd: 0, ...o,
});
const PRICES: Price[] = [
  { id: 'p1', provider: 'gemini', model: 'gemini-3.5-flash-lite', effective_from: '2026-07-20', input_usd: 0.3, cached_usd: 0.03, audio_usd: 0.3, output_usd: 2.5, source: null, used: true },
  { id: 'p2', provider: 'gemini', model: 'gemini-3.6-flash', effective_from: '2026-01-01', input_usd: 0.75, cached_usd: 0.075, audio_usd: null, output_usd: 3.75, source: null, used: false },
  { id: 'p3', provider: 'gemini', model: 'gemini-3.6-flash', effective_from: '2027-01-01', input_usd: 1.5, cached_usd: 0.15, audio_usd: null, output_usd: 7.5, source: null, used: false },
];

describe('where the money goes', () => {
  it('criterion 2: 5,400 in, 3,600 from the cache, 260 out on flash-lite = 0.002378 dollars, by type', () => {
    const b = breakdown([row({ input_tokens: 5400, cached_tokens: 3600, output_tokens: 260, cost_usd: 0.002378 })], PRICES);
    expect(b.lines.map((l) => [l.key, l.tokens, Number(l.cost.toFixed(6))])).toEqual([
      ['input', 5400, 0.00162], ['cached', 3600, 0.000108], ['output', 260, 0.00065], ['voice_in', 0, 0], ['voice_out', 0, 0],
    ]);
    expect(Number(b.cost.toFixed(6))).toBe(0.002378);
    expect(b.unpricedTokens).toBe(0);
  });

  it('the voice: its sound and its text out are their own lines', () => {
    const b = breakdown([row({ kind: 'transcribe', input_tokens: 220, audio_tokens: 320, output_tokens: 30 })], PRICES);
    expect(b.lines.find((l) => l.key === 'voice_in')!.tokens).toBe(540);
    expect(b.lines.find((l) => l.key === 'voice_out')!.tokens).toBe(30);
    expect(b.lines.find((l) => l.key === 'input')!.tokens).toBe(0);
  });

  it('a model with no price: its tokens counted, its cost unknown (never 0)', () => {
    const b = breakdown([row({ model: 'new-model', input_tokens: 1000, unpriced_calls: 1 })], PRICES);
    expect(b.unpricedTokens).toBe(1000);
    expect(b.cost).toBe(0);
  });

  it('criterion 3: gemini-3.6-flash on 31 December and on 1 January, each at its own price', () => {
    expect(priceOn(PRICES, 'gemini', 'gemini-3.6-flash', '2026-12-31')?.input_usd).toBe(0.75);
    expect(priceOn(PRICES, 'gemini', 'gemini-3.6-flash', '2027-01-01')?.input_usd).toBe(1.5);
    expect(priceOn(PRICES, 'gemini', 'gemini-3.5-flash-lite', '2026-07-19')).toBeNull();
  });
});

describe('the period', () => {
  const rows = [
    row({ day: '2026-12-27', cost_usd: 0.4, calls: 3 }),
    row({ day: '2026-12-29', cost_usd: 0.1, calls: 1, failed_calls: 1 }),
    row({ day: '2026-12-29', kind: 'transcribe', cost_usd: 0.05, audio_seconds: 12 }),
    row({ day: '2026-12-29', tenant_id: null, tenant_name: null, kind: 'admin_test', cost_usd: 0.01 }),
    row({ day: '2026-12-28', tenant_id: 't2', tenant_name: 'خياط النخبة', cost_usd: 0.2 }),
  ];

  it('the totals: every call of the period, the tests too, the replies and the voice apart', () => {
    const t = totals(rows);
    expect(Number(t.cost.toFixed(4))).toBe(0.76);
    expect(t.calls).toBe(7);
    expect(t.failed).toBe(1);
    expect(Number(t.byGroup.replies.toFixed(4))).toBe(0.7);
    expect(t.byGroup.voice).toBe(0.05);
    expect(t.byGroup.tests).toBe(0.01);
    expect(t.audioSeconds).toBe(12);
  });

  it('every day of the period, the empty ones too, and they add up to the total', () => {
    const d = daily(rows, '2026-12-26', '2026-12-29', (r) => r.cost_usd);
    expect(d.map((x) => x.day)).toEqual(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29']);
    expect(d[0]).toEqual({ day: '2026-12-26', replies: 0, voice: 0, tests: 0 });
    expect(d.reduce((s, x) => s + x.replies + x.voice + x.tests, 0)).toBeCloseTo(totals(rows).cost, 10);
  });

  it('the shops that cost most, without the platform\'s own tests', () => {
    expect(topShops(rows, 6).map((s) => [s.name, Number(s.cost.toFixed(2))])).toEqual([['ثوب الديرة', 0.55], ['خياط النخبة', 0.2]]);
  });

  it('each shop: its messages, voice, cost and cost per message', () => {
    const shops = [{ id: 't1', name: 'ثوب الديرة', is_test: false, assistant_enabled: true, daily_limit: null, opted_in: true },
      { id: 't3', name: 'محل ما استعمل سالم', is_test: false, assistant_enabled: true, daily_limit: 5, opted_in: false }];
    const table = shopTable(shops, rows, [{ day: '2026-12-29', tenant_id: 't1', count: 5 }]);
    expect(table[0]).toMatchObject({ id: 't1', messages: 5, voice: 1 });
    expect(Number(table[0].cost.toFixed(2))).toBe(0.55);
    expect(Number(table[0].perMessage!.toFixed(2))).toBe(0.11);
    expect(table[1]).toMatchObject({ id: 't3', messages: 0, cost: 0, perMessage: null });
  });

  it('the days of «this month», «last 7 days», «today», «last month»', () => {
    expect(periodRange('month', '2026-12-29')).toEqual({ from: '2026-12-01', to: '2026-12-29' });
    expect(periodRange('7d', '2026-12-29')).toEqual({ from: '2026-12-23', to: '2026-12-29' });
    expect(periodRange('today', '2026-12-29')).toEqual({ from: '2026-12-29', to: '2026-12-29' });
    expect(periodRange('last_month', '2027-01-05')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('the forecast, the bill, the calculator', () => {
  it('the end of the month: spent ÷ whole days × the month\'s days, and nothing before 3 days', () => {
    expect(forecast({ start: '2026-12-01', days: 31, completed_days: 2, cost_completed_usd: 1, cost_today_usd: 0, unpriced_calls: 0 })).toBeNull();
    expect(forecast({ start: '2026-12-01', days: 31, completed_days: 10, cost_completed_usd: 5, cost_today_usd: 0.3, unpriced_calls: 0 })).toBe(15.5);
  });

  it('the bill: more than 5% apart is flagged', () => {
    expect(billCheck(7.4, 7.21)).toEqual({ diffPct: expect.closeTo(2.57, 2), off: false });
    expect(billCheck(7.4, 6.9)?.off).toBe(true);
    expect(billCheck(0, 1)).toBeNull();
  });

  it('the calculator, from the last 30 days\' real averages', () => {
    const c = calculator({ shops: 50, perDay: 20, voicePct: 30, voiceSeconds: 10 },
      { messages: 1000, chat_cost_usd: 2, voice_cost_usd: 0.05, voice_calls: 50, audio_seconds: 500 }, null);
    expect(c).toEqual({ messages: 30000, monthlyUsd: expect.closeTo(69, 6), perShopUsd: expect.closeTo(1.38, 6) });
  });

  it('no voice measured yet: its cost from the model\'s price (32 tokens a second)', () => {
    expect(voiceEstimatePerMessage(PRICES[0], 10)).toBeCloseTo((10 * 32 * 0.3 + 220 * 0.3 + 30 * 2.5) / 1e6, 12);
    expect(calculator({ shops: 1, perDay: 1, voicePct: 0, voiceSeconds: 10 }, { messages: 0, chat_cost_usd: 0, voice_cost_usd: 0, voice_calls: 0, audio_seconds: 0 }, PRICES[0])).toBeNull();
  });
});

describe('the Excel file', () => {
  it('a cell that would run as a formula is written as text', () => {
    expect(cellSafe('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")');
    for (const s of ['+1', '-1', '@SUM(A1)', '\tx']) expect(cellSafe(s).startsWith('\'')).toBe(true);
    expect(cellSafe('ثوب الديرة')).toBe('ثوب الديرة');
    expect(cellSafe(5)).toBe(5);
  });

  it('one line per day, shop, kind and model, with the same cost as the page', () => {
    const rows = [row({ tenant_name: '=cmd|calc', input_tokens: 5400, cached_tokens: 3600, output_tokens: 260, cost_usd: 0.002378 })];
    const out = exportRows(rows, { platform: 'المنصة', kind: (k) => k, rate: 3.75 });
    expect(out).toEqual([{ day: '2026-12-29', shop: '\'=cmd|calc', kind: 'chat', channel: 'app', provider: 'gemini', model: 'gemini-3.5-flash-lite',
      calls: 1, failed: 0, input: 5400, cached: 3600, audio: 0, output: 260, audio_seconds: 0, cost_usd: 0.002378, cost_sar: 0.0089175 }]);
  });
});

describe('what the overview warns of, and what they ask about', () => {
  it('a price that changes in the next 31 days', () => {
    expect(upcomingPrices(PRICES, '2026-12-29').map((p) => [p.model, p.effective_from])).toEqual([['gemini-3.6-flash', '2027-01-01']]);
    expect(upcomingPrices(PRICES, '2026-11-15')).toEqual([]);
    expect(upcomingPrices(PRICES, '2027-01-02')).toEqual([]);
  });

  it('each tool in a topic, and the topics added up', () => {
    expect(['getSalesSummary', 'getRevenueReport', 'getTopSellingItems'].map(topicOf)).toEqual(['sales', 'sales', 'sales']);
    expect(['getPendingOrders', 'getInventoryStatus', 'getCustomerHistory', 'getSupplierBalance', 'draftInventoryItem', 'guidedTour', 'somethingNew'].map(topicOf))
      .toEqual(['orders', 'inventory', 'customers', 'suppliers', 'add_item', 'explain', 'other']);
    expect(topics([{ name: 'getSalesSummary', calls: 3, denied: 1 }, { name: 'getRevenueReport', calls: 2, denied: 0 }, { name: 'guidedTour', calls: 1, denied: 0 }]))
      .toEqual([['sales', 5], ['explain', 1]]);
  });
});
