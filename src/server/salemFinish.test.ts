import { describe, it, expect, vi } from 'vitest';

const generateText = vi.fn();
vi.mock('./assistantTurn.ts', () => ({ loadAi: async () => ({ generateText, stepCountIs: (n: number) => ({ steps: n }) }) }));
vi.mock('./assistantContext.ts', () => ({ shopToday: () => '2026-12-28' }));
vi.mock('./logger.ts', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { buildSalemFinish, withoutFinalText } from './salemFinish';

const sales = { name: 'getSalesSummary', result: { totalSales: 1280, invoiceCount: 4, appliedStartDate: '2026-12-28', appliedEndDate: '2026-12-28' } };
const toolTurn = [
  { role: 'assistant', content: [{ type: 'tool-call', toolCallId: 'a', toolName: 'getSalesSummary', input: {} }] },
  { role: 'tool', content: [{ type: 'tool-result', toolCallId: 'a', toolName: 'getSalesSummary', output: {} }] },
  { role: 'assistant', content: [{ type: 'text', text: 'اليوم 1,500' }] },
];

describe('withoutFinalText', () => {
  it('drops the last reply\'s words and keeps the tool calls and results', () => {
    expect(withoutFinalText(toolTurn)).toEqual(toolTurn.slice(0, 2));
  });

  it('keeps a tool call that shares the last message with words', () => {
    const msgs = [{ role: 'assistant', content: [{ type: 'text', text: 'لحظة' }, { type: 'tool-call', toolCallId: 'b' }] }];
    expect(withoutFinalText(msgs)).toEqual([{ role: 'assistant', content: [{ type: 'tool-call', toolCallId: 'b' }] }]);
  });

  it('leaves a list that does not end with the assistant as it is', () => {
    const msgs = [{ role: 'user', content: 'هلا' }];
    expect(withoutFinalText(msgs)).toEqual(msgs);
  });
});

describe('buildSalemFinish', () => {
  const instructions = [
    { role: 'system' as const, content: 'PERSONA عندنا 3 طلبات' },
    { role: 'system' as const, content: 'يتحدث معك الآن: نعمان. اليوم 2026-12-28' },
  ];

  it('a right reply goes out cleaned; the model is not asked again', async () => {
    generateText.mockReset();
    const finish = buildSalemFinish({ instructions, messages: [{ role: 'user', content: 'كم بعنا؟' }], tools: {} });
    const text = await finish({ text: '**اليوم 1,280 من 4 فواتير**', toolResults: [sales], model: {}, responseMessages: toolTurn });
    expect(text).toBe('اليوم 1,280 من 4 فواتير');
    expect(generateText).not.toHaveBeenCalled();
  });

  it('a wrong number: the same model again, with the tool results, no tools run, and the note last', async () => {
    generateText.mockReset();
    generateText.mockResolvedValue({ text: 'اليوم 1,280 من 4 فواتير' });
    const model = { id: 'm' };
    const finish = buildSalemFinish({ instructions, messages: [{ role: 'user', content: 'كم بعنا؟' }], tools: { getSalesSummary: {} }, temperature: 0.3, maxOutputTokens: 800 });
    const text = await finish({ text: 'اليوم 1,500', toolResults: [sales], model, responseMessages: toolTurn });
    expect(text).toBe('اليوم 1,280 من 4 فواتير');
    const call = generateText.mock.calls[0][0];
    expect(call.model).toBe(model);
    expect(call.toolChoice).toBe('none');
    expect(call.messages).toEqual([{ role: 'user', content: 'كم بعنا؟' }, ...toolTurn.slice(0, 2)]);
    expect(call.instructions).toHaveLength(3);
    expect(call.instructions[2].content).toContain('1500');
  });

  it('the second go is a call too: its steps go in the same try (seen-assistant-admin-task.md, phase 1)', async () => {
    generateText.mockReset();
    const steps = [{ usage: { inputTokens: 900, outputTokens: 30 } }];
    generateText.mockResolvedValue({ text: 'اليوم 1,280 من 4 فواتير', steps });
    const usage = { addResult: vi.fn() };
    const finish = buildSalemFinish({ instructions, messages: [{ role: 'user', content: 'كم بعنا؟' }], tools: {}, usage: usage as any });
    await finish({ text: 'اليوم 1,500', toolResults: [sales], model: {}, responseMessages: toolTurn });
    expect(usage.addResult).toHaveBeenCalledWith(expect.objectContaining({ steps }));
  });

  it('a number Salem said earlier in the chat is not a source -- only what the person wrote', async () => {
    generateText.mockReset();
    generateText.mockResolvedValue({ text: 'عندنا 3 زباين', steps: [] });
    const finish = buildSalemFinish({ instructions, messages: [
      { role: 'user', content: 'وش عندنا اليوم؟' }, { role: 'assistant', content: 'عندنا 3 أصناف قريبة من النفاد' }, { role: 'user', content: 'كم زبون عندنا؟' },
    ], tools: {} });
    const text = await finish({ text: 'عندنا 3 زباين', toolResults: [], model: {}, responseMessages: [] });
    expect(text).toBe('ما قدرت أتأكد من الأرقام الحين، اسألني مرة ثانية');
  });

  it('no tool in the first try: the second may call the tools, and what they return counts', async () => {
    generateText.mockReset();
    generateText.mockResolvedValue({ text: 'عندنا 54 زبون', steps: [{ toolResults: [{ toolName: 'getCustomerStats', output: { totalCustomers: 54 } }] }] });
    const finish = buildSalemFinish({ instructions, messages: [{ role: 'user', content: 'كم زبون عندنا؟' }], tools: { getCustomerStats: {} } });
    const text = await finish({ text: 'عندنا 3 زباين', toolResults: [], model: {}, responseMessages: [] });
    expect(text).toBe('عندنا 54 زبون');
    const call = generateText.mock.calls[0][0];
    expect(call.toolChoice).toBeUndefined();
    expect(call.stopWhen).toBeDefined();
  });

  it('the persona\'s example numbers are not taken as data', async () => {
    generateText.mockReset();
    generateText.mockResolvedValue({ text: 'عندنا 3 طلبات' });
    const finish = buildSalemFinish({ instructions, messages: [{ role: 'user', content: 'كم طلب عندنا؟' }], tools: {} });
    const text = await finish({ text: 'عندنا 3 طلبات', toolResults: [], model: {}, responseMessages: [] });
    expect(text).toBe('ما قدرت أتأكد من الأرقام الحين، اسألني مرة ثانية');
  });
});
