import { describe, it, expect, vi } from 'vitest';

vi.mock('./aiProviderRegistry.ts', () => ({ buildModelForProvider: vi.fn(async () => ({})) }));
vi.mock('./logger.ts', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

import { streamAssistantReply, endTurnWithError } from './assistantReply';
import { createTurnTimer } from './assistantTimings';
import { createUsageMeter } from './assistantUsage';
import { logger } from './logger.ts';

// seen-assistant-speed-task.md, phase 0: the reply says how long the model
// took to its first output, how long each tool took and how many model
// steps there were -- the same stream, plus one closing "timings" line.

function fakeRes() {
  const lines: string[] = [];
  return {
    lines,
    headersSent: false,
    setHeader: vi.fn(),
    write: (s: string) => { lines.push(s.trim()); return true; },
    end: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  };
}

function scripted(clock: { advance: (ms: number) => void }) {
  return async function* () {
    yield { type: 'start-step' };
    clock.advance(400);
    yield { type: 'tool-call', toolCallId: 'a', toolName: 'getSalesSummary', input: {} };
    clock.advance(120);
    yield { type: 'tool-result', toolCallId: 'a', toolName: 'getSalesSummary', output: { total: 10 } };
    yield { type: 'finish-step' };
    yield { type: 'start-step' };
    clock.advance(300);
    yield { type: 'text-delta', text: 'المبيعات 10' };
    clock.advance(80);
    yield { type: 'finish-step' };
  };
}

function fakeClock(start = 0) {
  let now = start;
  return { clock: () => now, advance: (ms: number) => { now += ms; } };
}

const candidate = [{ providerKey: 'gemini', modelName: 'm', apiKey: 'k' }];

describe('streamAssistantReply timings', () => {
  it('ends the stream with one timings line: first output, each tool, the steps', async () => {
    const c = fakeClock();
    const timer = createTurnTimer(c.clock);
    timer.mark('pre_model');
    const res = fakeRes();
    const gen = scripted(c);
    await streamAssistantReply(candidate, () => ({ fullStream: gen() }), res, async () => {}, timer);

    const parsed = res.lines.map((l) => JSON.parse(l));
    expect(parsed.map((p) => p.t)).toEqual(['status', 'tool', 'text', 'timings']);
    const t = parsed[3].v;
    expect(t.phases.model_first_output).toBe(400);
    expect(t.phases['tool.getSalesSummary']).toBe(120);
    expect(t.counts['tool.getSalesSummary']).toBe(1);
    expect(t.phases.model_rest).toBe(500);
    expect(t.steps).toBe(2);
    expect(t.total).toBe(900);
    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({ timings: t }), '[assistant-timings]');
  });

  it('sends no timings line when no timer is given (the old stream, unchanged)', async () => {
    const c = fakeClock();
    const res = fakeRes();
    const gen = scripted(c);
    await streamAssistantReply(candidate, () => ({ fullStream: gen() }), res, async () => {});
    expect(res.lines.map((l) => JSON.parse(l).t)).toEqual(['status', 'tool', 'text']);
  });

  it('times a tool that failed too', async () => {
    const c = fakeClock();
    const timer = createTurnTimer(c.clock);
    const res = fakeRes();
    async function* gen() {
      yield { type: 'tool-call', toolCallId: 'b', toolName: 'getInventoryStatus', input: {} };
      c.advance(50);
      yield { type: 'tool-error', toolCallId: 'b', toolName: 'getInventoryStatus', error: new Error('x') };
    }
    await streamAssistantReply(candidate, () => ({ fullStream: gen() }), res, async () => {}, timer);
    const last = JSON.parse(res.lines[res.lines.length - 1]);
    expect(last.t).toBe('timings');
    expect(last.v.phases['tool.getInventoryStatus']).toBe(50);
  });
});

// seen-assistant-admin-task.md, phase 1 (criterion 1): a reply that used a tool made two calls; its line is the sum.
describe('streamAssistantReply usage', () => {
  const usage = (i: number, o: number) => ({ inputTokens: i, inputTokenDetails: { cacheReadTokens: 0 }, outputTokens: o, outputTokenDetails: {} });

  it('every call of the reply goes in its one line; a provider that failed first has its own', async () => {
    const meter = createUsageMeter({ tenantId: 't1', userId: 'u1', kind: 'chat' });
    const res = fakeRes();
    let call = 0;
    const two = [{ providerKey: 'groq', modelName: 'g', apiKey: 'k' }, ...candidate];
    async function* failing() { yield { type: 'error', error: new Error('provider down') }; }
    async function* working() {
      yield { type: 'tool-call', toolCallId: 'a', toolName: 'getSalesSummary', input: {} };
      yield { type: 'tool-result', toolCallId: 'a', toolName: 'getSalesSummary', output: { total: 10 } };
      yield { type: 'finish-step', usage: usage(2000, 30) };
      yield { type: 'text-delta', text: 'المبيعات 10' };
      yield { type: 'finish-step', usage: usage(2300, 12) };
    }
    await streamAssistantReply(two, () => ({ fullStream: call++ === 0 ? failing() : working() }), res, async () => {}, undefined, undefined, meter);
    const db = { calls: [] as any[], rpc: vi.fn(async (_n: string, a: any) => { db.calls.push(a.p_event); return { error: null }; }) };
    await meter.flush(db as any);
    expect(db.calls.map((e) => [e.provider, e.status, e.input_tokens, e.output_tokens, e.steps])).toEqual([
      ['groq', 'failed', null, null, 0],
      ['gemini', 'ok', 4300, 42, 2],
    ]);
  });

  it('a reply with no words and no tool: empty', async () => {
    const meter = createUsageMeter({ tenantId: 't1', userId: 'u1', kind: 'chat' });
    async function* nothing() { yield { type: 'finish-step', usage: usage(100, 0) }; }
    await streamAssistantReply(candidate, () => ({ fullStream: nothing() }), fakeRes(), async () => {}, undefined, undefined, meter);
    const db = { calls: [] as any[], rpc: vi.fn(async (_n: string, a: any) => { db.calls.push(a.p_event); return { error: null }; }) };
    await meter.flush(db as any);
    expect(db.calls[0].status).toBe('empty');
  });
});

describe('streamAssistantReply after the «thinking» line', () => {
  it('does not set headers again, and says the failure in the stream instead of a 502', async () => {
    const res = fakeRes();
    res.headersSent = true;
    res.setHeader.mockImplementation(() => { throw new Error('ERR_HTTP_HEADERS_SENT'); });
    async function* gen() { yield { type: 'error', error: new Error('provider down') }; }
    const out = await streamAssistantReply(candidate, () => ({ fullStream: gen() }), res, async () => {});
    expect(out).toBeNull();
    expect(res.status).not.toHaveBeenCalled();
    expect(res.lines.map((l) => JSON.parse(l))).toEqual([{ t: 'error' }]);
    expect(res.end).toHaveBeenCalled();
  });
});

// Seen on staging (13 Dec): after the «thinking» line an unexpected error in
// the chat route left the reply open with nothing in it.
describe('endTurnWithError', () => {
  it('before anything was sent: a 500 with the message', () => {
    const res = fakeRes();
    endTurnWithError(res as any, 'خطأ');
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'خطأ' });
  });

  it('after the «thinking» line: an error line, and the reply is closed', () => {
    const res = { ...fakeRes(), headersSent: true, writableEnded: false };
    endTurnWithError(res as any, 'خطأ');
    expect(res.lines).toEqual(['{"t":"error"}']);
    expect(res.end).toHaveBeenCalledOnce();
  });

  it('a reply already closed is left alone', () => {
    const res = { ...fakeRes(), headersSent: true, writableEnded: true };
    endTurnWithError(res as any, 'خطأ');
    expect(res.lines).toEqual([]);
    expect(res.end).not.toHaveBeenCalled();
  });
});

// seen-salem-employee-task.md, phase 1 item 3: with a finishing step, the
// reply's words are held until the model is done, then sent once, as the
// finishing step returned them (cleaned and checked).
describe('streamAssistantReply with a finishing step', () => {
  function twoDeltas() {
    return async function* () {
      yield { type: 'tool-call', toolCallId: 'a', toolName: 'getSalesSummary', input: {} };
      yield { type: 'tool-result', toolCallId: 'a', toolName: 'getSalesSummary', output: { totalSales: 10 } };
      yield { type: 'text-delta', text: '**المبيعات ' };
      yield { type: 'text-delta', text: '10**' };
    };
  }

  it('sends no text while the model writes, then one text line with what the finishing step returns', async () => {
    const res = fakeRes();
    const finish = vi.fn(async ({ text }: { text: string }) => text.replace(/\*/g, ''));
    const gen = twoDeltas();
    const out = await streamAssistantReply(candidate, () => ({ fullStream: gen(), responseMessages: Promise.resolve([{ role: 'tool' }]) }), res, async () => {}, undefined, finish);
    const parsed = res.lines.map((l) => JSON.parse(l));
    expect(parsed.map((p) => p.t)).toEqual(['status', 'tool', 'text']);
    expect(parsed[2].v).toBe('المبيعات 10');
    expect(finish).toHaveBeenCalledWith(expect.objectContaining({
      text: '**المبيعات 10**',
      toolResults: [{ name: 'getSalesSummary', result: { totalSales: 10 } }],
      responseMessages: [{ role: 'tool' }],
    }));
    expect(out?.text).toBe('المبيعات 10');
  });

  it('an empty result from the finishing step sends no text line', async () => {
    const res = fakeRes();
    const gen = twoDeltas();
    await streamAssistantReply(candidate, () => ({ fullStream: gen() }), res, async () => {}, undefined, async () => '');
    expect(res.lines.map((l) => JSON.parse(l).t)).toEqual(['status', 'tool']);
  });

  it('a model that fails before any tool, with words held back, moves to the next provider', async () => {
    const res = fakeRes();
    const onFallback = vi.fn(async () => {});
    let call = 0;
    const build = () => {
      call++;
      if (call === 1) {
        return { fullStream: (async function* () { yield { type: 'text-delta', text: 'نص' }; throw new Error('boom'); })() };
      }
      return { fullStream: (async function* () { yield { type: 'text-delta', text: 'تمام' }; })() };
    };
    const two = [...candidate, { providerKey: 'openai', modelName: 'm2', apiKey: 'k2' }];
    await streamAssistantReply(two, build, res, onFallback, undefined, async ({ text }) => text);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(res.lines.map((l) => JSON.parse(l))).toEqual([{ t: 'text', v: 'تمام' }]);
  });
});

describe('streamAssistantReply: words before and after a tool call', () => {
  it('are two messages, an empty line between them, not glued together', async () => {
    const res = fakeRes();
    const gen = (async function* () {
      yield { type: 'text-delta', text: 'اختر الزبون وسجل العربون' };
      yield { type: 'tool-call', toolCallId: 'a', toolName: 'guidedTour', input: {} };
      yield { type: 'tool-result', toolCallId: 'a', toolName: 'guidedTour', output: { topic: 'orders_add', action: 'offer' } };
      yield { type: 'finish-step' };
      yield { type: 'text-delta', text: 'تبي أوريك وين؟' };
      yield { type: 'finish-step' };
    })();
    const out = await streamAssistantReply(candidate, () => ({ fullStream: gen }), res, async () => {}, undefined, async ({ text }) => text);
    expect(out?.text).toBe('اختر الزبون وسجل العربون\n\nتبي أوريك وين؟');
  });
});
