import { describe, expect, it } from 'vitest';
import { conversationTitle, isConversationId, isReplyId, needsStoring, readConversation, storeQuestion, listConversations, plainPreview } from './assistantHistory';

describe('isConversationId', () => {
  it('accepts a UUID and nothing else', () => {
    expect(isConversationId('3f2b8c1e-9a4d-4c7e-8b21-5d6f7a8b9c0d')).toBe(true);
    expect(isConversationId('3f2b8c1e9a4d4c7e8b215d6f7a8b9c0d')).toBe(false);
    expect(isConversationId("'; delete from x; --")).toBe(false);
    expect(isConversationId(undefined)).toBe(false);
  });
});

describe('isReplyId', () => {
  it('accepts the browser reply ids', () => {
    expect(isReplyId('3f2b8c1e-9a4d-4c7e-8b21-5d6f7a8b9c0d')).toBe(true);
    expect(isReplyId('rmk2abc123xyz')).toBe(true);
    expect(isReplyId('short')).toBe(false);
  });
});

describe('conversationTitle', () => {
  it('is the question on one line, cut at 80 characters', () => {
    expect(conversationTitle('  كم مبيعات\nاليوم؟ ')).toBe('كم مبيعات اليوم؟');
    const long = conversationTitle('س'.repeat(200));
    expect(long).toHaveLength(80);
    expect(long.endsWith('…')).toBe(true);
    expect(conversationTitle('   ')).toBe('…');
  });
});

describe('needsStoring', () => {
  it('does not store a retried question twice', () => {
    expect(needsStoring({ role: 'user', content: 'كم مبيعات اليوم؟' }, 'كم مبيعات اليوم؟')).toBe(false);
  });

  it('stores a new question, or the same question asked again after a reply', () => {
    expect(needsStoring(null, 'سؤال')).toBe(true);
    expect(needsStoring({ role: 'assistant', content: 'رد' }, 'سؤال')).toBe(true);
    expect(needsStoring({ role: 'user', content: 'سؤال آخر' }, 'سؤال')).toBe(true);
  });
});

describe('readConversation', () => {
  // seen-assistant-salem-chat-task.md: a reopened conversation shows each bubble's time -- yours as well as Salem's.
  it('every message carries its time', async () => {
    const chain = (result: unknown) => {
      const q: any = { select: () => q, eq: () => q, gte: () => q, order: () => q, limit: async () => result, maybeSingle: async () => result };
      return q;
    };
    const db = {
      from: (table: string) => table === 'assistant_conversations'
        ? chain({ data: { id: 'c1', title: 'س', updated_at: '2026-12-24T09:00:00Z' }, error: null })
        : chain({ data: [
          { role: 'user', content: 'كم بعنا؟', created_at: '2026-12-24T09:41:00Z' },
          { role: 'assistant', content: 'بعتوا 2,340.', tool_results: [], reply_id: 'r1', created_at: '2026-12-24T09:42:00Z' },
        ], error: null }),
    };
    const conv = await readConversation(db, { userId: 'u', tenantId: 't' }, 'c1');
    expect(conv!.messages.map((m: any) => m.at)).toEqual([Date.parse('2026-12-24T09:41:00Z'), Date.parse('2026-12-24T09:42:00Z')]);
  });
});

// seen-salem-chat-round2-task.md, phase 3: the quote is saved with the question and read back with it; the
// stored question text and the conversation's title are the question alone.
describe('the quote', () => {
  const chain = (result: unknown, seen: { inserts: Array<[string, any]>; selects: string[] }, table: string) => {
    const q: any = {
      select: (cols: string) => { seen.selects.push(`${table}:${cols}`); return q; },
      eq: () => q, gte: () => q, order: () => q, limit: (n: number) => (n === 1 ? q : Promise.resolve(result)),
      maybeSingle: async () => result, update: () => q,
      insert: async (row: any) => { seen.inserts.push([table, row]); return { error: null }; },
    };
    return q;
  };

  it('storeQuestion keeps it on the question\'s row, not in its text or the title', async () => {
    const seen = { inserts: [] as Array<[string, any]>, selects: [] as string[] };
    const db = { from: (table: string) => chain({ data: null, error: null }, seen, table) };
    await storeQuestion(db, { userId: 'u', tenantId: 't' }, 'c1', 'وش رقم طلب أحمد؟', { role: 'assistant', text: 'عندك طلبين متأخرين' });
    const conv = seen.inserts.find(([t]) => t === 'assistant_conversations')![1];
    const msg = seen.inserts.find(([t]) => t === 'assistant_messages')![1];
    expect(conv.title).toBe('وش رقم طلب أحمد؟');
    expect(msg.content).toBe('وش رقم طلب أحمد؟');
    expect(msg.quote).toEqual({ role: 'assistant', text: 'عندك طلبين متأخرين' });
  });

  it('no quote: the column stays empty', async () => {
    const seen = { inserts: [] as Array<[string, any]>, selects: [] as string[] };
    const db = { from: (table: string) => chain({ data: null, error: null }, seen, table) };
    await storeQuestion(db, { userId: 'u', tenantId: 't' }, 'c1', 'كم بعنا؟');
    expect(seen.inserts.find(([t]) => t === 'assistant_messages')![1].quote).toBeNull();
  });

  it('readConversation returns it on your message', async () => {
    const seen = { inserts: [] as Array<[string, any]>, selects: [] as string[] };
    const db = {
      from: (table: string) => table === 'assistant_conversations'
        ? chain({ data: { id: 'c1', title: 'س', updated_at: '2026-12-24T09:00:00Z' }, error: null }, seen, table)
        : chain({ data: [
          { role: 'assistant', content: 'عندك طلبين متأخرين.', tool_results: [], created_at: '2026-12-24T09:41:00Z' },
          { role: 'user', content: 'وش رقم طلب أحمد؟', quote: { role: 'assistant', text: 'عندك طلبين متأخرين' }, created_at: '2026-12-24T09:42:00Z' },
        ], error: null }, seen, table),
    };
    const conv = await readConversation(db, { userId: 'u', tenantId: 't' }, 'c1');
    expect(seen.selects.some((s) => s.startsWith('assistant_messages:') && s.includes('quote'))).toBe(true);
    expect(conv!.messages[1].quote).toEqual({ role: 'assistant', text: 'عندك طلبين متأخرين' });
    expect(conv!.messages[0].quote).toBeUndefined();
  });
});

// seen-salem-chat-round2-task.md, phase 4: the list shows each conversation's last message -- read in the same
// query, 120 characters without Markdown; a reply that is only data names its tool.
describe('the last message in the list', () => {
  it('plainPreview: no Markdown, one line, 120 characters', () => {
    expect(plainPreview('**أحمد** عنده [طلب 151](/orders/151)\n- جاهز')).toBe('أحمد عنده طلب 151 جاهز');
    const long = plainPreview('س'.repeat(200));
    expect(long).toHaveLength(120);
    expect(long.endsWith('…')).toBe(true);
  });

  it('listConversations reads the last message in the same query', async () => {
    const calls: string[] = [];
    const rows = [
      { id: 'c1', title: 'وش المتأخر؟', updated_at: '2026-12-24T09:00:00Z', assistant_messages: [{ role: 'assistant', content: 'عندك **طلبين** متأخرين.', tool_results: [] }] },
      { id: 'c2', title: 'كم بعنا؟', updated_at: '2026-12-23T09:00:00Z', assistant_messages: [{ role: 'assistant', content: '', tool_results: [{ name: 'getSalesSummary', result: {} }] }] },
      { id: 'c3', title: 'شكراً', updated_at: '2026-12-22T09:00:00Z', assistant_messages: [{ role: 'user', content: 'شكراً', tool_results: [] }] },
      { id: 'c4', title: 'فاضية', updated_at: '2026-12-21T09:00:00Z', assistant_messages: [] },
    ];
    const q: any = {
      select: (cols: string) => { calls.push(`select ${cols}`); return q; },
      eq: () => q, gte: () => q,
      order: (col: string, o: any) => { calls.push(`order ${col} ${o?.referencedTable ?? ''}`); return q; },
      limit: (n: number, o: any) => { calls.push(`limit ${n} ${o?.referencedTable ?? ''}`); return o?.referencedTable ? q : Promise.resolve({ data: rows, error: null }); },
    };
    let froms = 0;
    const out = await listConversations({ from: () => { froms++; return q; } }, { userId: 'u', tenantId: 't' });
    expect(froms).toBe(1);
    expect(calls).toContain('select id, title, updated_at, assistant_messages(role, content, tool_results)');
    expect(calls).toContain('order id assistant_messages');
    expect(calls).toContain('limit 1 assistant_messages');
    expect(out.map((c: any) => c.lastMessage)).toEqual([
      { role: 'assistant', text: 'عندك طلبين متأخرين.' },
      { role: 'assistant', text: '', tool: 'getSalesSummary' },
      { role: 'user', text: 'شكراً' },
      undefined,
    ]);
  });
});
