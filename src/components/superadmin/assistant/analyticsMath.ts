/* seen-assistant-admin-task.md, phase 2: the numbers of the assistant centre, from what the database gives
   (assistant_analytics). Pure functions: every tab and the Excel file read the same lines, so they agree
   (criterion 4). Dollars throughout; the page shows riyals with the rate beside. */

export type UsageKind = 'chat' | 'transcribe' | 'admin_test' | 'connection_test';
export type Group = 'replies' | 'voice' | 'tests';

export interface UsageRow {
  day: string; tenant_id: string | null; tenant_name: string | null; kind: UsageKind; channel: string;
  provider: string; model: string; calls: number; failed_calls: number; unpriced_calls: number;
  input_tokens: number; cached_tokens: number; audio_tokens: number; output_tokens: number; reasoning_tokens: number;
  audio_seconds: number; cost_usd: number;
}
export interface Price {
  id: string; provider: string; model: string; effective_from: string; input_usd: number; cached_usd: number | null;
  audio_usd: number | null; output_usd: number; source: string | null; used: boolean;
}
export interface Shop { id: string; name: string; is_test: boolean; assistant_enabled: boolean; daily_limit: number | null; opted_in: boolean }
export interface MessageDay { day: string; tenant_id: string; count: number }
export interface MonthSoFar { start: string; days: number; completed_days: number; cost_completed_usd: number; cost_today_usd: number; unpriced_calls: number }
export interface Last30 { messages: number; chat_cost_usd: number; voice_cost_usd: number; voice_calls: number; audio_seconds: number }

export const groupOf = (kind: UsageKind): Group => (kind === 'chat' ? 'replies' : kind === 'transcribe' ? 'voice' : 'tests');
const n = (v: unknown) => Number(v) || 0;

export function totals(rows: UsageRow[]) {
  const t = { calls: 0, failed: 0, unpriced: 0, input: 0, cached: 0, audio: 0, output: 0, reasoning: 0, audioSeconds: 0, cost: 0,
    byGroup: { replies: 0, voice: 0, tests: 0 } as Record<Group, number>, callsByGroup: { replies: 0, voice: 0, tests: 0 } as Record<Group, number> };
  for (const r of rows) {
    t.calls += n(r.calls); t.failed += n(r.failed_calls); t.unpriced += n(r.unpriced_calls);
    t.input += n(r.input_tokens); t.cached += n(r.cached_tokens); t.audio += n(r.audio_tokens);
    t.output += n(r.output_tokens); t.reasoning += n(r.reasoning_tokens); t.audioSeconds += n(r.audio_seconds);
    t.cost += n(r.cost_usd);
    t.byGroup[groupOf(r.kind)] += n(r.cost_usd);
    t.callsByGroup[groupOf(r.kind)] += n(r.calls);
  }
  return t;
}

/** Each day from `from` to `to` (YYYY-MM-DD), the empty ones too, with a value per group. */
export function daily(rows: UsageRow[], from: string, to: string, pick: (r: UsageRow) => number) {
  const out: { day: string; replies: number; voice: number; tests: number }[] = [];
  const at = new Map<string, (typeof out)[number]>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const point = { day: d, replies: 0, voice: 0, tests: 0 };
    out.push(point);
    at.set(d, point);
  }
  for (const r of rows) {
    const point = at.get(r.day);
    if (point) point[groupOf(r.kind)] += pick(r);
  }
  return out;
}

export function addDays(day: string, k: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + k);
  return d.toISOString().slice(0, 10);
}

export type PeriodKey = 'month' | '7d' | 'today' | 'last_month';
export function periodRange(key: PeriodKey, today: string): { from: string; to: string } {
  if (key === 'today') return { from: today, to: today };
  if (key === '7d') return { from: addDays(today, -6), to: today };
  const first = `${today.slice(0, 7)}-01`;
  if (key === 'month') return { from: first, to: today };
  const lastOfPrev = addDays(first, -1);
  return { from: `${lastOfPrev.slice(0, 7)}-01`, to: lastOfPrev };
}

/** The shops that cost most in the period; the platform's own tests (no shop) are not a shop. */
export function topShops(rows: UsageRow[], k: number) {
  const by = new Map<string, { id: string; name: string; cost: number }>();
  for (const r of rows) {
    if (!r.tenant_id) continue;
    const s = by.get(r.tenant_id) ?? { id: r.tenant_id, name: r.tenant_name ?? r.tenant_id, cost: 0 };
    s.cost += n(r.cost_usd);
    by.set(r.tenant_id, s);
  }
  return [...by.values()].filter((s) => s.cost > 0).sort((a, b) => b.cost - a.cost).slice(0, k);
}

export function shopTable(shops: Shop[], rows: UsageRow[], messages: MessageDay[]) {
  const cost = new Map<string, number>(), voice = new Map<string, number>(), msgs = new Map<string, number>();
  for (const r of rows) {
    if (!r.tenant_id) continue;
    cost.set(r.tenant_id, (cost.get(r.tenant_id) ?? 0) + n(r.cost_usd));
    if (r.kind === 'transcribe') voice.set(r.tenant_id, (voice.get(r.tenant_id) ?? 0) + n(r.calls));
  }
  for (const m of messages) msgs.set(m.tenant_id, (msgs.get(m.tenant_id) ?? 0) + n(m.count));
  return shops.map((s) => {
    const c = cost.get(s.id) ?? 0, m = msgs.get(s.id) ?? 0;
    return { ...s, messages: m, voice: voice.get(s.id) ?? 0, cost: c, perMessage: m > 0 ? c / m : null };
  });
}

/** Spent in the month's whole days ÷ those days × the month's days. Not before 3 whole days. */
export function forecast(m: MonthSoFar): number | null {
  if (!m || m.completed_days < 3) return null;
  return (n(m.cost_completed_usd) / m.completed_days) * m.days;
}

/** The price a call on `day` was charged at: the latest one that began on or before it. */
export function priceOn(prices: Price[], provider: string, model: string, day: string): Price | null {
  let best: Price | null = null;
  for (const p of prices) {
    if (p.provider !== provider || p.model !== model || p.effective_from > day) continue;
    if (!best || p.effective_from > best.effective_from) best = p;
  }
  return best;
}

export type LineKey = 'input' | 'cached' | 'output' | 'voice_in' | 'voice_out';
/** «Where the money goes»: the tokens and their cost by type, each line at the price of its day. */
export function breakdown(rows: UsageRow[], prices: Price[]) {
  const lines: Record<LineKey, { key: LineKey; tokens: number; cost: number }> = {
    input: { key: 'input', tokens: 0, cost: 0 }, cached: { key: 'cached', tokens: 0, cost: 0 }, output: { key: 'output', tokens: 0, cost: 0 },
    voice_in: { key: 'voice_in', tokens: 0, cost: 0 }, voice_out: { key: 'voice_out', tokens: 0, cost: 0 },
  };
  let unpricedTokens = 0;
  const add = (k: LineKey, tokens: number, perMillion: number | null) => {
    lines[k].tokens += tokens;
    if (perMillion !== null) lines[k].cost += (tokens * perMillion) / 1e6;
  };
  for (const r of rows) {
    const p = priceOn(prices, r.provider, r.model, r.day);
    const inP = p ? p.input_usd : null, cachedP = p ? p.cached_usd ?? p.input_usd : null;
    const audioP = p ? p.audio_usd ?? p.input_usd : null, outP = p ? p.output_usd : null;
    if (!p) unpricedTokens += n(r.input_tokens) + n(r.cached_tokens) + n(r.audio_tokens) + n(r.output_tokens);
    if (r.kind === 'transcribe') {
      add('voice_in', n(r.input_tokens), inP);
      add('voice_in', n(r.cached_tokens), cachedP);
      add('voice_in', n(r.audio_tokens), audioP);
      add('voice_out', n(r.output_tokens), outP);
    } else {
      add('input', n(r.input_tokens), inP);
      add('cached', n(r.cached_tokens), cachedP);
      add('voice_in', n(r.audio_tokens), audioP);
      add('output', n(r.output_tokens), outP);
    }
  }
  const list = [lines.input, lines.cached, lines.output, lines.voice_in, lines.voice_out];
  return { lines: list, cost: list.reduce((s, l) => s + l.cost, 0), tokens: list.reduce((s, l) => s + l.tokens, 0), unpricedTokens };
}

/** Our cost of a month next to the provider's bill: more than 5% apart is flagged. */
export function billCheck(billUsd: number, oursUsd: number): { diffPct: number; off: boolean } | null {
  if (!(billUsd > 0)) return null;
  const diffPct = (Math.abs(billUsd - oursUsd) / billUsd) * 100;
  return { diffPct, off: diffPct > 5 };
}

/** Gemini hears 32 tokens a second; a voice message also sends ~220 tokens of instructions and gets ~30 back. */
export function voiceEstimatePerMessage(p: Price, seconds: number): number {
  return (seconds * 32 * (p.audio_usd ?? p.input_usd) + 220 * p.input_usd + 30 * p.output_usd) / 1e6;
}

/** A month for `shops` shops: from the last 30 days' real cost per message (and per second of voice). */
export function calculator(q: { shops: number; perDay: number; voicePct: number; voiceSeconds: number }, last30: Last30, active: Price | null) {
  if (!last30 || !(last30.messages > 0)) return null;
  const messages = Math.max(0, q.shops) * Math.max(0, q.perDay) * 30;
  const perMessage = n(last30.chat_cost_usd) / last30.messages;
  const voiceMessages = messages * (Math.min(100, Math.max(0, q.voicePct)) / 100);
  const seconds = Math.max(0, q.voiceSeconds);
  const perVoice = last30.audio_seconds > 0 ? (n(last30.voice_cost_usd) / last30.audio_seconds) * seconds
    : active ? voiceEstimatePerMessage(active, seconds) : 0;
  const monthlyUsd = messages * perMessage + voiceMessages * perVoice;
  return { messages, monthlyUsd, perShopUsd: q.shops > 0 ? monthlyUsd / q.shops : 0 };
}

/** A text cell that a spreadsheet would run as a formula is written as text. */
export function cellSafe<T>(v: T): T | string {
  return typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

/** The Excel file: one line per day, shop, kind, channel and model -- the same lines as the page. */
export function exportRows(rows: UsageRow[], o: { platform: string; kind: (k: UsageKind) => string; rate: number }) {
  return rows.map((r) => ({
    day: r.day, shop: cellSafe(r.tenant_name ?? o.platform), kind: cellSafe(o.kind(r.kind)), channel: cellSafe(r.channel),
    provider: cellSafe(r.provider), model: cellSafe(r.model), calls: n(r.calls), failed: n(r.failed_calls),
    input: n(r.input_tokens), cached: n(r.cached_tokens), audio: n(r.audio_tokens), output: n(r.output_tokens),
    audio_seconds: n(r.audio_seconds), cost_usd: n(r.cost_usd), cost_sar: n(r.cost_usd) * o.rate,
  }));
}

/** Prices that begin in the next 31 days: the overview says so before the bill does. */
export function upcomingPrices(prices: Price[], today: string): Price[] {
  const until = addDays(today, 31);
  return prices.filter((p) => p.effective_from > today && p.effective_from <= until).sort((a, b) => a.effective_from.localeCompare(b.effective_from));
}

export type Topic = 'sales' | 'orders' | 'inventory' | 'customers' | 'suppliers' | 'add_item' | 'explain' | 'other';
/** What a question was about, from the tool Salem used to answer it. */
export function topicOf(tool: string): Topic {
  if (/^draftInventory/i.test(tool)) return 'add_item';
  if (/sales|revenue|selling|invoice/i.test(tool)) return 'sales';
  if (/order/i.test(tool)) return 'orders';
  if (/inventory|stock/i.test(tool)) return 'inventory';
  if (/customer/i.test(tool)) return 'customers';
  if (/supplier/i.test(tool)) return 'suppliers';
  if (/tour|help|explain|guide/i.test(tool)) return 'explain';
  return 'other';
}
export function topics(tools: { name: string; calls: number; denied: number }[]): [Topic, number][] {
  const by = new Map<Topic, number>();
  for (const x of tools) {
    const c = n(x.calls);
    if (c > 0) by.set(topicOf(x.name), (by.get(topicOf(x.name)) ?? 0) + c);
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1]);
}
