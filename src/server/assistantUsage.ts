import { randomUUID } from 'node:crypto';
import { logger } from './logger.ts';

/* seen-assistant-admin-task.md, phase 1 (measuring): every call to an AI provider leaves one line of numbers in
   assistant_usage_events -- tokens, time, the result -- and the database prices it at that day's price
   (record_assistant_usage). Numbers only: no question, reply, voice or key ever goes in. */

export type UsageKind = 'chat' | 'transcribe' | 'admin_test' | 'connection_test';
export type UsageStatus = 'ok' | 'empty' | 'failed' | 'stopped';

export interface UsageNumbers {
  /** Input without the cache (and without the voice). */
  input: number | null;
  cached: number | null;
  audio: number | null;
  /** Output with the thinking. */
  output: number | null;
  /** Already in output; shown only. */
  reasoning: number | null;
}

const EMPTY: UsageNumbers = { input: null, cached: null, audio: null, output: null, reasoning: null };
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Gemini says how much of the input was voice; the other providers take no voice here. */
function audioTokens(provider: string, part: any): number {
  if (provider !== 'gemini') return 0;
  const details = part?.providerMetadata?.google?.usageMetadata?.promptTokensDetails;
  if (!Array.isArray(details)) return 0;
  return details.reduce((sum: number, d: any) => sum + (d?.modality === 'AUDIO' ? num(d.tokenCount) ?? 0 : 0), 0);
}

/**
 * One call's usage, from the AI SDK's finish-step (or a generateText step). The SDK gives every provider the
 * input with the cache read inside it, and the output with the thinking inside it: the cache read is taken
 * out of the input (the cache written is paid as input), the output is kept whole. Nothing counted twice.
 */
export function usageFrom(provider: string, part: any): UsageNumbers {
  const u = part?.usage;
  const total = num(u?.inputTokens);
  const output = num(u?.outputTokens);
  if (total === null && output === null) return { ...EMPTY };
  const cached = num(u?.inputTokenDetails?.cacheReadTokens) ?? 0;
  const audio = audioTokens(provider, part);
  return {
    input: total === null ? null : Math.max(0, total - cached - audio),
    cached,
    audio,
    output,
    reasoning: num(u?.outputTokenDetails?.reasoningTokens) ?? 0,
  };
}

const add = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));
function sum(a: UsageNumbers, b: UsageNumbers): UsageNumbers {
  return { input: add(a.input, b.input), cached: add(a.cached, b.cached), audio: add(a.audio, b.audio), output: add(a.output, b.output), reasoning: add(a.reasoning, b.reasoning) };
}

interface Attempt {
  id: string;
  provider: string;
  model: string;
  startedAt: number;
  firstMs: number | null;
  totalMs: number | null;
  steps: number;
  tokens: UsageNumbers;
  status: UsageStatus | null;
}

export interface UsageBase {
  tenantId?: string | null;
  userId?: string | null;
  kind: UsageKind;
  channel?: 'app' | 'whatsapp';
}

interface Db { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }> }

function eventOf(base: UsageBase, a: Attempt, status: UsageStatus) {
  return {
    id: a.id,
    tenant_id: base.tenantId ?? null,
    user_id: base.userId ?? null,
    kind: base.kind,
    channel: base.channel ?? 'app',
    provider: a.provider,
    model: a.model,
    input_tokens: a.tokens.input,
    cached_tokens: a.tokens.cached,
    audio_tokens: a.tokens.audio,
    output_tokens: a.tokens.output,
    reasoning_tokens: a.tokens.reasoning,
    steps: a.steps,
    first_ms: a.firstMs,
    total_ms: a.totalMs ?? Date.now() - a.startedAt,
    status,
  };
}

async function write(db: Db, event: ReturnType<typeof eventOf>): Promise<void> {
  try {
    const { error } = await db.rpc('record_assistant_usage', { p_event: event });
    if (error) throw new Error(error.message);
  } catch (err) {
    // Never the reply's problem: the person already has it.
    logger.error({ err, kind: event.kind, provider: event.provider }, '[assistant-usage] recording failed');
  }
}

export interface UsageMeter {
  /** A try with this provider and model begins (after its model is built). */
  start(provider: string, model: string): void;
  /** The try's first words or tool call. */
  first(): void;
  /** One call's usage (a finish-step part). */
  step(part: any): void;
  /** More calls in the same try (salemFinish's second go): each of its steps. */
  addResult(result: { steps?: any[] } | null | undefined): void;
  end(status: Exclude<UsageStatus, 'stopped'>): void;
  /** Writes every try once, after the reply. A person who left before the end makes the last try «stopped». */
  flush(db: Db, opts?: { stopped?: boolean }): Promise<void>;
}

export function createUsageMeter(base: UsageBase): UsageMeter {
  const attempts: Attempt[] = [];
  let flushed = false;
  const current = () => attempts[attempts.length - 1];
  const open = () => { const a = current(); return a && a.status === null ? a : null; };
  return {
    start(provider, model) {
      attempts.push({ id: randomUUID(), provider, model, startedAt: Date.now(), firstMs: null, totalMs: null, steps: 0, tokens: { ...EMPTY }, status: null });
    },
    first() {
      const a = open();
      if (a && a.firstMs === null) a.firstMs = Date.now() - a.startedAt;
    },
    step(part) {
      const a = open();
      if (!a) return;
      a.steps++;
      a.tokens = sum(a.tokens, usageFrom(a.provider, part));
    },
    addResult(result) {
      for (const s of result?.steps ?? []) this.step(s);
    },
    end(status) {
      const a = open();
      if (!a) return;
      a.status = status;
      a.totalMs = Date.now() - a.startedAt;
    },
    async flush(db, opts) {
      if (flushed) return;
      flushed = true;
      const last = attempts.length - 1;
      for (const [i, a] of attempts.entries()) {
        const status: UsageStatus = opts?.stopped && i === last && a.status !== 'failed' ? 'stopped' : a.status ?? 'failed';
        await write(db, eventOf(base, a, status));
      }
    },
  };
}

/** One call outside the chat (the admin's test, the connection test): its line, written at once. */
/** What a call outside the chat cost, as recorded: the admin's «جرّب» shows it (seen-assistant-admin-task.md, phase 3). */
export interface CallSummary { inputTokens: number | null; cachedTokens: number | null; outputTokens: number | null; ms: number; costUsd: number | null }

export async function recordProviderCall(db: Db, call: UsageBase & { provider: string; model: string; startedAt: number; result?: { steps?: any[] } | null; failed?: boolean }): Promise<CallSummary> {
  const m = createUsageMeter(call);
  m.start(call.provider, call.model);
  m.addResult(call.result);
  m.end(call.failed ? 'failed' : 'ok');
  const out: CallSummary = { inputTokens: null, cachedTokens: null, outputTokens: null, ms: Date.now() - call.startedAt, costUsd: null };
  // The call began before the meter: its time counts from then.
  await m.flush({
    rpc: async (name, args) => {
      const event: Record<string, any> = { ...(args.p_event as Record<string, any>), total_ms: Date.now() - call.startedAt };
      Object.assign(out, { inputTokens: event.input_tokens, cachedTokens: event.cached_tokens, outputTokens: event.output_tokens, ms: event.total_ms });
      const r: any = await db.rpc(name, { p_event: event });
      // No price, or not recorded: unknown, never 0 (founder question 4).
      if (!r?.error && r?.data?.cost_usd !== null && r?.data?.cost_usd !== undefined) out.costUsd = Number(r.data.cost_usd);
      return r;
    },
  });
  return out;
}

/** A call outside the chat, measured: its line is written (worked or failed), its answer or error passed on. */
export async function measuredCall<T extends { steps?: any[] }>(db: Db, base: UsageBase & { provider: string; model: string }, call: () => Promise<T>): Promise<T> {
  const startedAt = Date.now();
  try {
    const result = await call();
    await recordProviderCall(db, { ...base, startedAt, result });
    return result;
  } catch (err) {
    await recordProviderCall(db, { ...base, startedAt, failed: true });
    throw err;
  }
}
