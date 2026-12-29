import { describe, it, expect, vi } from 'vitest';

vi.mock('./logger.ts', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import { usageFrom, createUsageMeter, recordProviderCall, measuredCall } from './assistantUsage';
import { logger } from './logger.ts';

// seen-assistant-admin-task.md, phase 1: every call to a provider leaves one line of numbers. The AI SDK gives
// each provider's usage in one shape: the input with the cache inside it, the output with the thinking inside
// it. A line keeps the input without the cache, so nothing is counted twice.

/** A finish-step part as the AI SDK gives it. */
const step = (inputTokens: number | undefined, cacheRead: number | undefined, outputTokens: number | undefined, reasoning?: number, extra: Record<string, unknown> = {}) => ({
  type: 'finish-step',
  usage: {
    inputTokens,
    inputTokenDetails: { noCacheTokens: inputTokens === undefined ? undefined : inputTokens - (cacheRead ?? 0), cacheReadTokens: cacheRead, cacheWriteTokens: undefined },
    outputTokens,
    outputTokenDetails: { textTokens: undefined, reasoningTokens: reasoning },
    totalTokens: undefined,
  },
  ...extra,
});

describe('usageFrom: one shape for each provider', () => {
  it('gemini: 9,000 in of which 3,600 from the cache, 260 out with 40 of thinking', () => {
    expect(usageFrom('gemini', step(9000, 3600, 260, 40))).toEqual({ input: 5400, cached: 3600, audio: 0, output: 260, reasoning: 40 });
  });

  it('gemini: the voice is its own count, taken out of the input', () => {
    const part = step(1000, 0, 50, 0, { providerMetadata: { google: { usageMetadata: { promptTokensDetails: [{ modality: 'AUDIO', tokenCount: 320 }, { modality: 'TEXT', tokenCount: 680 }] } } } });
    expect(usageFrom('gemini', part)).toEqual({ input: 680, cached: 0, audio: 320, output: 50, reasoning: 0 });
  });

  it('anthropic: the cache written is paid as input, the cache read is apart', () => {
    const part = step(1500, 400, 90, 10);
    part.usage.inputTokenDetails.cacheWriteTokens = 100 as any; // total = 1000 plain + 100 written + 400 read
    expect(usageFrom('anthropic', part)).toEqual({ input: 1100, cached: 400, audio: 0, output: 90, reasoning: 10 });
  });

  it('openai and groq: no cache read given is 0 from the cache', () => {
    expect(usageFrom('openai', step(700, 200, 30))).toEqual({ input: 500, cached: 200, audio: 0, output: 30, reasoning: 0 });
    expect(usageFrom('groq', step(700, undefined, 30))).toEqual({ input: 700, cached: 0, audio: 0, output: 30, reasoning: 0 });
  });

  it('no usage given: empty, not 0', () => {
    expect(usageFrom('gemini', { type: 'finish-step' })).toEqual({ input: null, cached: null, audio: null, output: null, reasoning: null });
    expect(usageFrom('gemini', step(undefined, undefined, undefined))).toEqual({ input: null, cached: null, audio: null, output: null, reasoning: null });
  });
});

function fakeDb(fail = false) {
  const calls: any[] = [];
  return {
    calls,
    rpc: vi.fn(async (name: string, args: any) => { calls.push({ name, ...args }); return fail ? { error: { message: 'down' } } : { data: { recorded: true }, error: null }; }),
  };
}

describe('the meter: one line per try, written after the reply', () => {
  it('a reply with a tool: the line is the sum of its calls, and its retry from salemFinish', async () => {
    const m = createUsageMeter({ tenantId: 't1', userId: 'u1', kind: 'chat' });
    m.start('gemini', 'gemini-3.5-flash-lite');
    m.first();
    m.step(step(3000, 0, 40, 10));
    m.step(step(3500, 3000, 120, 20));
    m.addResult({ steps: [step(4000, 3000, 60)] });
    m.end('ok');
    const db = fakeDb();
    await m.flush(db as any);
    expect(db.calls).toHaveLength(1);
    const ev = db.calls[0].p_event;
    expect(db.calls[0].name).toBe('record_assistant_usage');
    expect(ev).toMatchObject({
      tenant_id: 't1', user_id: 'u1', kind: 'chat', channel: 'app', provider: 'gemini', model: 'gemini-3.5-flash-lite',
      input_tokens: 3000 + 500 + 1000, cached_tokens: 6000, audio_tokens: 0, output_tokens: 220, reasoning_tokens: 30, steps: 3, status: 'ok',
    });
    expect(ev.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(typeof ev.first_ms).toBe('number');
    expect(typeof ev.total_ms).toBe('number');
  });

  it('each try is its own line, the failed one too; one with no tokens stays empty', async () => {
    const m = createUsageMeter({ tenantId: 't1', userId: 'u1', kind: 'chat' });
    m.start('gemini', 'a');
    m.end('failed');
    m.start('openai', 'b');
    m.step(step(100, 0, 10));
    m.end('ok');
    const db = fakeDb();
    await m.flush(db as any);
    const [failed, ok] = db.calls.map((c) => c.p_event);
    expect(failed).toMatchObject({ provider: 'gemini', status: 'failed', input_tokens: null, output_tokens: null, steps: 0 });
    expect(failed.first_ms).toBeNull();
    expect(ok).toMatchObject({ provider: 'openai', status: 'ok', input_tokens: 100 });
    expect(failed.id).not.toBe(ok.id);
  });

  it('the person left before the end: stopped', async () => {
    const m = createUsageMeter({ tenantId: 't1', userId: 'u1', kind: 'chat' });
    m.start('gemini', 'a');
    m.step(step(100, 0, 10));
    m.end('ok');
    const db = fakeDb();
    await m.flush(db as any, { stopped: true });
    expect(db.calls[0].p_event.status).toBe('stopped');
  });

  it('a try never ended (an error out of the loop) is written as failed', async () => {
    const m = createUsageMeter({ tenantId: null, userId: 'u1', kind: 'chat' });
    m.start('gemini', 'a');
    const db = fakeDb();
    await m.flush(db as any);
    expect(db.calls[0].p_event.status).toBe('failed');
  });

  it('writing fails: nothing thrown, it goes to the server log', async () => {
    const m = createUsageMeter({ tenantId: 't1', userId: 'u1', kind: 'chat' });
    m.start('gemini', 'a');
    m.end('ok');
    const db = fakeDb(true);
    await expect(m.flush(db as any)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(expect.anything(), '[assistant-usage] recording failed');
  });

  it('flushed twice: written once', async () => {
    const m = createUsageMeter({ tenantId: 't1', userId: 'u1', kind: 'chat' });
    m.start('gemini', 'a');
    m.end('ok');
    const db = fakeDb();
    await m.flush(db as any);
    await m.flush(db as any);
    expect(db.calls).toHaveLength(1);
  });

  it('nothing in it: nothing written', async () => {
    const db = fakeDb();
    await createUsageMeter({ tenantId: 't1', userId: 'u1', kind: 'chat' }).flush(db as any);
    expect(db.calls).toHaveLength(0);
  });
});

describe('recordProviderCall: the admin\'s test and the connection test', () => {
  it('a call that worked: its steps; one that failed: failed with no tokens', async () => {
    const db = fakeDb();
    await recordProviderCall(db as any, { kind: 'connection_test', userId: 'admin', provider: 'gemini', model: 'm', startedAt: Date.now() - 50, result: { steps: [step(12, 0, 5)] } });
    await recordProviderCall(db as any, { kind: 'admin_test', userId: 'admin', provider: 'gemini', model: 'm', startedAt: Date.now(), failed: true });
    expect(db.calls[0].p_event).toMatchObject({ kind: 'connection_test', tenant_id: null, input_tokens: 12, output_tokens: 5, status: 'ok', steps: 1 });
    expect(db.calls[1].p_event).toMatchObject({ kind: 'admin_test', status: 'failed', input_tokens: null });
  });
});

describe('recordProviderCall: what the admin\'s «جرّب» shows (seen-assistant-admin-task.md, phase 3 item 7)', () => {
  it('the tokens, the time and the cost the database recorded', async () => {
    const db = { rpc: async () => ({ data: { recorded: true, cost_usd: 0.002378 }, error: null }) };
    const out = await recordProviderCall(db as any, { kind: 'admin_test', userId: 'admin', provider: 'gemini', model: 'm', startedAt: Date.now() - 40, result: { steps: [step(9000, 3600, 260)] } });
    expect(out).toMatchObject({ inputTokens: 5400, cachedTokens: 3600, outputTokens: 260, costUsd: 0.002378 });
    expect(out.ms).toBeGreaterThanOrEqual(40);
  });
  it('a model with no price, or a record that failed: the cost is unknown, not 0', async () => {
    const none = { rpc: async () => ({ data: { recorded: true, cost_usd: null }, error: null }) };
    expect((await recordProviderCall(none as any, { kind: 'admin_test', provider: 'gemini', model: 'm', startedAt: Date.now() })).costUsd).toBeNull();
    const failing = { rpc: async () => ({ data: null, error: { message: 'x' } }) };
    expect((await recordProviderCall(failing as any, { kind: 'admin_test', provider: 'gemini', model: 'm', startedAt: Date.now() })).costUsd).toBeNull();
  });
});

describe('measuredCall: a call wrapped, its line written, its answer or error unchanged', () => {
  it('worked: the answer, and an ok line', async () => {
    const db = fakeDb();
    const out = await measuredCall(db as any, { kind: 'connection_test', userId: 'admin', provider: 'gemini', model: 'm' }, async () => ({ text: 'تم', steps: [step(12, 0, 5)] }));
    expect(out.text).toBe('تم');
    expect(db.calls[0].p_event).toMatchObject({ kind: 'connection_test', status: 'ok', input_tokens: 12 });
  });

  it('failed: the same error, and a failed line', async () => {
    const db = fakeDb();
    await expect(measuredCall(db as any, { kind: 'connection_test', userId: 'admin', provider: 'gemini', model: 'm' }, async () => { throw new Error('bad key'); })).rejects.toThrow('bad key');
    expect(db.calls[0].p_event).toMatchObject({ status: 'failed', input_tokens: null });
  });
});
