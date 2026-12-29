import { describe, it, expect, vi } from 'vitest';
import { simulateReadableStream, stepCountIs, streamText, tool } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { z } from 'zod';

vi.mock('./logger.ts', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

// seen-assistant-admin-task.md, phase 4: the questions Salem couldn't answer.
const { buildCantAnswerTool, unansweredFrom, unansweredRecorder, taughtAnswersBlock, estimateTokens, CANT_ANSWER_REPLY, SERVER_TOPICS, FIXED_LINES } = await import('./assistantUnanswered');
const { ASSISTANT_PERSONA_AND_KNOWLEDGE } = await import('./assistantReply');
let built: any = null;
vi.mock('./aiProviderRegistry.ts', () => ({ buildModelForProvider: vi.fn(async () => built) }));
const { streamAssistantReply } = await import('./assistantReply');

const USAGE = { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 5, text: 5, reasoning: undefined } };
/** A model that writes «said» (if any), then calls cantAnswer. */
function modelThatGivesUp(said: string) {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          ...(said ? [{ type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: said }, { type: 'text-end', id: 't' }] : []),
          { type: 'tool-call', toolCallId: 'c1', toolName: 'cantAnswer', input: JSON.stringify({ reason: 'no_explain', topic: 'تعديل الفاتورة' }) },
          { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, logprobs: undefined, usage: USAGE },
        ] as any[],
      }),
    }),
  });
}
function fakeRes() {
  const lines: any[] = [];
  return { lines, headersSent: true, setHeader: vi.fn(), write: (s: string) => { lines.push(JSON.parse(s)); return true; }, end: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
}
const tools = () => ({ ...buildCantAnswerTool(z, tool), getSalesSummary: tool({ description: 's', inputSchema: z.object({}), execute: async () => ({ total: 1 }) }) });

describe('cantAnswer: one call to the provider, nothing on the page (criterion 13)', () => {
  it('the tool has no execute, so the SDK (ai 7) stops at it: one call, no result', async () => {
    const model = modelThatGivesUp('هذي ما عندي خبر عنها.');
    const result = streamText({ model, prompt: 'كيف أعدّل الفاتورة؟', tools: tools(), stopWhen: stepCountIs(5) });
    const parts: string[] = [];
    for await (const p of result.fullStream) parts.push(p.type);
    expect(model.doStreamCalls).toHaveLength(1);
    expect(parts).toContain('tool-call');
    expect(parts).not.toContain('tool-result');
    expect(parts).not.toContain('tool-error');
    expect((buildCantAnswerTool(z, tool).cantAnswer as any).execute).toBeUndefined();
  });

  it('through the chat stream: the reply as written, no status or card for it, one line for the list', async () => {
    built = modelThatGivesUp('هذي ما عندي خبر عنها، تلقاها في صفحة المبيعات.');
    const res = fakeRes();
    const record = vi.fn(async () => {});
    const reply = await streamAssistantReply([{ providerKey: 'gemini', modelName: 'm', apiKey: 'k' }],
      (model) => streamText({ model, prompt: 'q', tools: tools(), stopWhen: stepCountIs(5) }), res, async () => {}, undefined, undefined, undefined, record);
    expect(built.doStreamCalls).toHaveLength(1);
    expect(res.lines).toEqual([{ t: 'text', v: 'هذي ما عندي خبر عنها، تلقاها في صفحة المبيعات.' }]);
    expect(record).toHaveBeenCalledTimes(1);
    expect(reply!.cantAnswer).toEqual({ reason: 'no_explain', topic: 'تعديل الفاتورة' });
  });

  it('it called cantAnswer and wrote nothing: the server says «ما أقدر أجاوبك على هذي الحين.»', async () => {
    built = modelThatGivesUp('');
    const res = fakeRes();
    const reply = await streamAssistantReply([{ providerKey: 'gemini', modelName: 'm', apiKey: 'k' }],
      (model) => streamText({ model, prompt: 'q', tools: tools(), stopWhen: stepCountIs(5) }), res, async () => {});
    expect(res.lines).toEqual([{ t: 'text', v: CANT_ANSWER_REPLY }]);
    expect(reply!.text).toBe('ما أقدر أجاوبك على هذي الحين.');
  });
});

describe('what goes in the list', () => {
  it('Salem\'s own call first; a tool error or a failed provider from the server; else nothing', () => {
    expect(unansweredFrom({ text: 'x', toolErrors: ['getSalesSummary'], cantAnswer: { reason: 'no_data', topic: 'مبيعات أمس' } }))
      .toEqual({ reason: 'no_data', topic: 'مبيعات أمس', source: 'salem' });
    expect(unansweredFrom({ text: 'x', toolErrors: ['getSalesSummary'] })).toEqual({ reason: 'technical', topic: 'خطأ تقني: getSalesSummary', source: 'server' });
    expect(unansweredFrom(null)).toEqual({ reason: 'technical', topic: 'خطأ تقني: المزوّد', source: 'server' });
    expect(unansweredFrom({ text: 'عندنا 3 طلبات', toolErrors: [] })).toBeNull();
    expect(unansweredFrom({ text: 'x', toolErrors: [], cantAnswer: { reason: 'daily_limit', topic: 'x' } })).toBeNull(); // not one of the six
  });

  // The 40 questions on staging (29 Dec): flash-lite says the persona's fixed lines and never calls cantAnswer.
  it('Salem\'s fixed lines without a call: the server records them itself', () => {
    expect(unansweredFrom({ text: 'هذي تسويها أنت من صفحتها في المبيعات ونقطة البيع.', toolErrors: [] }))
      .toEqual({ reason: 'cant_do', topic: SERVER_TOPICS.cant_do, source: 'server' });
    expect(unansweredFrom({ text: 'هذي ما عندي خبر عنها.', toolErrors: [] }))
      .toEqual({ reason: 'no_data', topic: SERVER_TOPICS.no_data, source: 'server' });
    expect(unansweredFrom({ text: 'هذي ما عندي خبر عنها، تلقاها في صفحتها بالنظام', toolErrors: [] })) // salemPolish's line
      .toEqual({ reason: 'no_data', topic: SERVER_TOPICS.no_data, source: 'server' });
    // The second run (29 Dec): the persona's «didn't understand» example and its scope line.
    expect(unansweredFrom({ text: 'ما فهمت عليك، وش تقصد؟', toolErrors: [] }))
      .toEqual({ reason: 'not_understood', topic: SERVER_TOPICS.not_understood, source: 'server' });
    expect(unansweredFrom({ text: 'أنا هنا لشغل المحل بس، اسألني عن المبيعات والطلبات والزباين.', toolErrors: [] }))
      .toEqual({ reason: 'outside', topic: SERVER_TOPICS.outside, source: 'server' });
    // Asking which supplier is a missing detail, not «didn't understand».
    expect(unansweredFrom({ text: 'من تقصد من الموردين؟ اذكر اسمه عشان أجيب لك رصيده.', toolErrors: [] })).toBeNull();
    // Salem's own call still comes first, with its own topic.
    expect(unansweredFrom({ text: 'هذي ما عندي خبر عنها.', toolErrors: [], cantAnswer: { reason: 'outside', topic: 'الإنستقرام' } }))
      .toEqual({ reason: 'outside', topic: 'الإنستقرام', source: 'salem' });
    // Not these: a refusal for the person's role, the daily limit, an empty but right answer.
    expect(unansweredFrom({ text: 'هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها', toolErrors: [] })).toBeNull();
    expect(unansweredFrom({ text: 'ما فيه طلبات متأخرة.', toolErrors: [] })).toBeNull();
  });

  it('the fixed lines in the persona are the ones the server looks for', () => {
    expect(ASSISTANT_PERSONA_AND_KNOWLEDGE).toContain(`قل: ${FIXED_LINES.no_data}`);
    expect(ASSISTANT_PERSONA_AND_KNOWLEDGE).toContain(`قل: ${FIXED_LINES.cant_do}`);
    expect(ASSISTANT_PERSONA_AND_KNOWLEDGE).toMatch(/استدعِ cantAnswer/);
    for (const line of Object.values(FIXED_LINES)) expect(ASSISTANT_PERSONA_AND_KNOWLEDGE).toContain(line);
  });

  it('the recorder: one call with the turn\'s page if it is a page name, never thrown', async () => {
    const rpc = vi.fn(async (..._a: any[]) => ({ error: null as any }));
    await unansweredRecorder({ rpc }, { tenantId: 't1', question: 'كيف أعدّل الفاتورة؟', page: 'sales' })({ text: 'ما أعرف', toolErrors: [], cantAnswer: { reason: 'no_explain', topic: 'تعديل' } });
    expect(rpc).toHaveBeenCalledWith('assistant_record_unanswered', { p: expect.objectContaining({ tenant_id: 't1', page: 'sales', reason: 'no_explain', channel: 'app', input: 'text', source: 'salem' }) });
    rpc.mockClear();
    await unansweredRecorder({ rpc }, { tenantId: 't1', question: 'q', page: '<script>' })({ text: '', toolErrors: ['x'] });
    expect(rpc.mock.calls[0][1].p.page).toBeNull();
    rpc.mockClear();
    await unansweredRecorder({ rpc }, { tenantId: 't1', question: 'q' })({ text: 'عندنا 3', toolErrors: [] });
    expect(rpc).not.toHaveBeenCalled();
    const failing = { rpc: vi.fn(async () => { throw new Error('down'); }) };
    await expect(unansweredRecorder(failing as any, { tenantId: 't1', question: 'q' })(null)).resolves.toBeUndefined();
  });
});

describe('the taught answers', () => {
  it('none: nothing added; some: each question and its answer, and about how many tokens they add', () => {
    expect(taughtAnswersBlock([])).toBe('');
    const block = taughtAnswersBlock([{ question: 'كيف أعدل الفاتورة؟', answer: 'من المبيعات افتحها واضغط تعديل.' }]);
    expect(block).toContain('سؤال: كيف أعدل الفاتورة؟');
    expect(block).toContain('الجواب: من المبيعات افتحها واضغط تعديل.');
    expect(estimateTokens('abcdef')).toBe(2);
  });
});
