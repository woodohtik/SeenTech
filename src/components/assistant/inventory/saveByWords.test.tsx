// @vitest-environment jsdom
import React, { useCallback, useState } from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../../i18n/locales/ar.json';

// seen-salem-employee-task.md, phase 3: saving by words. Salem's draft is words in his bubble ending «أحفظه؟»;
// no button anywhere. One word from the list («ايه»، «تمام»…) runs the add screen's own save in this page, once:
// your word, «يكتب…», and «حفظته لك.» only after it worked. Anything else goes to Salem. A newer draft takes the
// place of the older; after 30 minutes, or from an earlier visit, Salem says he lost it. The saves are mocked at
// the database's edge.
const createInventoryItem = vi.fn();
vi.mock('../../../services/inventoryCreate', async (orig) => ({
  ...(await orig<typeof import('../../../services/inventoryCreate')>()),
  createInventoryItem: (...a: unknown[]) => createInventoryItem(...a),
}));
const writeProductImportRows = vi.fn();
vi.mock('../../../utils/productImport', async (orig) => ({
  ...(await orig<typeof import('../../../utils/productImport')>()),
  writeProductImportRows: (...a: unknown[]) => writeProductImportRows(...a),
}));
vi.mock('../../../lib/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('./useInventoryActionContext', () => ({
  useInventoryActionContext: () => ({
    tenantId: 't1', currentStaff: { id: 's1', name: 'فهد' },
    categories: [{ category_key: 'fabric', measure_kind: 'length' }, { category_key: 'ready_made' }],
    categoryOptions: [{ value: 'ready_made', label: 'جاهز' }],
    loadBranches: async () => [{ id: 'b1', is_main: true }],
    loadTaken: async () => ({ skus: new Set(['111']), barcodes: new Set() }),
  }),
}));
vi.mock('./useImportReasons', () => ({ useImportReasons: () => ({ aliases: {}, reasons: {} }) }));
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ handleError: vi.fn(), error: vi.fn(), success: vi.fn() }) }));
const reportCardOutcome = vi.fn();
vi.mock('./reportOutcome', () => ({ reportCardOutcome: (...a: unknown[]) => reportCardOutcome(...a) }));

import { MessageList } from '../MessageList';
import type { AssistantAccess } from '../catalog';
import type { ChatMessage } from '../types';
import { withOutcome, requestContent } from './outcomes';
import { CardFlowContext, SAVED_ECHO_MS, useCardFlow, type CardFlow } from './useCardFlow';
import { rememberImportFile } from './importFile';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => { createInventoryItem.mockReset(); writeProductImportRows.mockReset(); reportCardOutcome.mockReset(); });
afterEach(cleanup);
Element.prototype.scrollIntoView = vi.fn();

const A = ar.ai.inventory;
const MIN = 60_000;
const draft = { name: 'ياباني أبيض', kind: 'fabric', unit: 'meter', pricePerUnit: 45, openingQuantity: 20, taxType: 'inclusive', minThreshold: 0, supplierName: 'الأمل' };
const draftReply = (id = 'r1', extra: Partial<typeof draft> = {}, at = Date.now()): ChatMessage => ({
  role: 'assistant', id, at, content: 'جهزته لك.',
  toolResults: [{ name: 'draftInventoryItem', live: true, result: { ready: true, missing: [], draft: { ...draft, ...extra } } }],
});
const all: AssistantAccess = { isAdmin: true, can: () => true };
let latest: ChatMessage[] = [];
let flow!: CardFlow;
let push!: (m: ChatMessage) => void;

/** The chat's own state and controller around the real list, as SeenAIFab wires them. */
function Chat({ start, access = all }: { start: ChatMessage[]; access?: AssistantAccess }) {
  const [messages, setMessages] = useState<ChatMessage[]>(start);
  const record = useCallback((id: string, i: number, o: any) => setMessages((p) => withOutcome(p, id, i, o)), []);
  flow = useCardFlow(setMessages, record, A.reply_failed);
  latest = messages;
  push = (m) => setMessages((p) => [...p, m]);
  return (
    <CardFlowContext.Provider value={flow}>
      <MessageList messages={messages} isSending={false} progress={null} notice={null} access={access}
        onAsk={vi.fn()} onRetry={vi.fn()} onNavigate={vi.fn()} onStartTour={vi.fn()} onRate={async () => true} onCloseRating={vi.fn()} pathname="/orders" />
    </CardFlowContext.Provider>
  );
}
const show = (props: React.ComponentProps<typeof Chat>) => render(<MemoryRouter><Chat {...props} /></MemoryRouter>);
const salemBubbles = () => [...document.querySelectorAll<HTMLElement>('[data-bubble="salem"]')];
const myBubbles = () => [...document.querySelectorAll<HTMLElement>('[data-bubble="me"]')];
/** What SeenAIFab does with your text: the flow takes it, or it goes to Salem as a message. */
const say = (text: string) => {
  let taken = false;
  act(() => { taken = flow.typed(text); });
  if (!taken) act(() => push({ role: 'user', content: text, at: Date.now() }));
  return taken;
};

describe('the draft: words, then «أحفظه؟», and no button', () => {
  it('the lines that matter, then the question; nothing to press', () => {
    show({ start: [draftReply()] });
    const bubble = salemBubbles().at(-1)!;
    expect(bubble).toHaveTextContent('ياباني أبيض');
    expect(bubble).toHaveTextContent(`${ar.inventory.selling_price_per_meter}: `);
    expect(bubble).toHaveTextContent(`${A.supplier}: الأمل`);
    for (const hidden of [A.sku, A.barcode, A.min]) expect(bubble).not.toHaveTextContent(hidden);
    expect(bubble.textContent!.trim()).toMatch(new RegExp(`${A.ask_save}`));
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(createInventoryItem).not.toHaveBeenCalled();
  });

  it('without inventory.create: no question, and «ايه» goes to Salem', () => {
    show({ start: [draftReply()], access: { isAdmin: false, can: (p) => p !== 'inventory.create' } });
    expect(screen.queryByText(A.ask_save)).toBeNull();
    expect(say('ايه')).toBe(false);
    expect(createInventoryItem).not.toHaveBeenCalled();
  });
});

describe('«ايه» saves it, once', () => {
  it('your word, «يكتب…», then «حفظته لك.» only after the save worked', async () => {
    let finish!: (v: unknown) => void;
    createInventoryItem.mockImplementation(() => new Promise((r) => { finish = r; }));
    show({ start: [draftReply()] });
    expect(say('ايه')).toBe(true);
    await waitFor(() => expect(createInventoryItem).toHaveBeenCalled());
    expect(myBubbles().at(-1)).toHaveTextContent('ايه');
    expect(document.querySelector('[data-typing]')).not.toBeNull();
    expect(document.body.textContent).not.toContain(A.reply_saved);
    await act(async () => { finish({ item: { id: 'i1' }, openingSaved: true }); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_saved));
    expect(document.querySelector('[data-typing]')).toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    const [, form] = createInventoryItem.mock.calls[0];
    expect(form).toMatchObject({ name: 'ياباني أبيض', category: 'fabric', pricePerUnit: 45, openingBalance: 20 });
    expect(latest[0].toolResults![0].outcome).toMatchObject({ status: 'saved', inChat: true });
    expect(requestContent(latest[0])).not.toContain('انحفظ');
    expect(latest.slice(1).map((m) => [m.role, m.content, Boolean(m.local)])).toEqual([['user', 'ايه', true], ['assistant', A.reply_saved, true]]);
    // Saved: a yes right after it is the same tap twice (golden 42: the save can end before the second «ايه»)
    // and is let go; after 3 seconds the next «تمام» is words to Salem.
    expect(say('ايه')).toBe(true);
    expect(myBubbles()).toHaveLength(1);
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + SAVED_ECHO_MS + 1);
    expect(say('تمام')).toBe(false);
    clock.mockRestore();
  });

  it('«ايه» twice fast, or «ايه» then «تمام»: one item', async () => {
    let finish!: (v: unknown) => void;
    createInventoryItem.mockImplementation(() => new Promise((r) => { finish = r; }));
    show({ start: [draftReply()] });
    expect(say('ايه')).toBe(true);
    expect(say('ايه')).toBe(true);
    expect(say('تمام')).toBe(true);
    await waitFor(() => expect(createInventoryItem).toHaveBeenCalled());
    await act(async () => { finish({ item: { id: 'i1' }, openingSaved: true }); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_saved));
    expect(createInventoryItem).toHaveBeenCalledTimes(1);
    expect(myBubbles()).toHaveLength(1);
  });

  it('«ايه بس غيّر السعر»: not saved, it goes to Salem -- and the draft no longer waits for a yes', () => {
    show({ start: [draftReply()] });
    expect(say('ايه بس غيّر السعر 50')).toBe(false);
    expect(say('ايه')).toBe(false);
    expect(createInventoryItem).not.toHaveBeenCalled();
  });

  it('a photo in between does not end it', async () => {
    createInventoryItem.mockResolvedValue({ item: { id: 'i1' }, openingSaved: true });
    show({ start: [draftReply()] });
    act(() => push({ role: 'user', content: 'صورة', photo: 'data:image/webp;base64,eA==', aside: true, at: Date.now() }));
    expect(flow.hasDraft()).toBe(true);
    expect(say('تمام')).toBe(true);
    await waitFor(() => expect(createInventoryItem).toHaveBeenCalledTimes(1));
  });

  it('a newer draft takes the older one\'s place: «ايه» saves the newer', async () => {
    createInventoryItem.mockResolvedValue({ item: { id: 'i1' }, openingSaved: true });
    show({ start: [draftReply('r1'), { role: 'user', content: 'السعر 50', at: Date.now() }, draftReply('r2', { pricePerUnit: 50 })] });
    expect(say('توكل')).toBe(true);
    await waitFor(() => expect(createInventoryItem).toHaveBeenCalledTimes(1));
    expect(createInventoryItem.mock.calls[0][1]).toMatchObject({ pricePerUnit: 50 });
  });

  it('the save fails: «ما انحفظ، جرّب مرة ثانية.» with the reason, and «ايه» again tries again', async () => {
    createInventoryItem.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    show({ start: [draftReply()] });
    say('ايه');
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_failed));
    expect(document.body.textContent).not.toContain(A.reply_saved);
    expect(latest[0].toolResults![0].outcome).toBeUndefined();
    createInventoryItem.mockResolvedValueOnce({ item: { id: 'i1' }, openingSaved: true });
    expect(say('ايه')).toBe(true);
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_saved));
    expect(createInventoryItem).toHaveBeenCalledTimes(2);
  });
});

describe('a draft that went', () => {
  it('after 30 minutes: «راحت عني…», nothing saved, and the next «ايه» goes to Salem', () => {
    show({ start: [draftReply('r1', {}, Date.now() - 31 * MIN)] });
    expect(flow.hasDraft()).toBe(false);
    expect(say('ايه')).toBe(true);
    expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_expired);
    expect(createInventoryItem).not.toHaveBeenCalled();
    expect(say('ايه')).toBe(false);
  });

  it('from an earlier visit (the page was closed): the same', () => {
    const old = draftReply();
    old.toolResults![0].live = false;
    show({ start: [old] });
    expect(say('تمام')).toBe(true);
    expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_expired);
    expect(createInventoryItem).not.toHaveBeenCalled();
  });

  it('29 minutes is still on', async () => {
    createInventoryItem.mockResolvedValue({ item: { id: 'i1' }, openingSaved: true });
    show({ start: [draftReply('r1', {}, Date.now() - 29 * MIN)] });
    expect(say('ايه')).toBe(true);
    await waitFor(() => expect(createInventoryItem).toHaveBeenCalledTimes(1));
  });
});

describe('the file: «أضيفهم؟» and the same words', () => {
  const raw: any[][] = [['الاسم', 'سعر البيع', 'التصنيف', 'SKU']];
  for (let i = 1; i <= 30; i++) raw.push([`منتج ${i}`, i === 28 || i === 29 ? '' : 10 + i, 'جاهز', i === 30 ? '111' : '']);
  rememberImportFile('f-30', 'منتجات.xlsx', { headerRow: raw[0].map(String), raw });
  const fileReply = (): ChatMessage => ({
    role: 'assistant', id: 'r9', at: Date.now(), content: 'جهزت الملف.',
    toolResults: [{ name: 'draftInventoryImport', live: true, result: { ready: true, fileId: 'f-30', columnOverrides: {}, defaults: {}, skipInvalid: true } }],
  });

  it('the count, the first 5, the rows that will not go and why, then the question', async () => {
    show({ start: [fileReply()] });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent('يضيف 27 صنف'));
    const bubble = salemBubbles().at(-1)!;
    expect(bubble).toHaveTextContent('منتج 5');
    expect(bubble).toHaveTextContent(A.import_skipped);
    expect(bubble).toHaveTextContent(A.ask_add);
  });

  it('«ايه»: added once, then what did not go -- without dashes or colons', async () => {
    writeProductImportRows.mockResolvedValue({ succeeded: 26, failures: [{ rowNumber: 5, name: 'منتج 4', skuText: '', reason: 'رفضته القاعدة' }], branchInventoryError: null });
    show({ start: [fileReply()] });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.ask_add));
    expect(say('ايه')).toBe(true);
    expect(say('ايه')).toBe(true);
    await waitFor(() => expect(salemBubbles().map((b) => b.textContent).join(' ')).toContain('حفظت لك 26 صنف.'));
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent('منتج 4'), { timeout: 4000 });
    const answer = latest.at(-1)!.content;
    expect(answer).not.toMatch(/^- |:/m);
    expect(writeProductImportRows).toHaveBeenCalledTimes(1);
    expect(writeProductImportRows.mock.calls[0][1]).toHaveLength(27);
  });

  it('a fabric saved, then the file at once: «تمام» adds the file (the second-yes grace is only for the same draft)', async () => {
    createInventoryItem.mockResolvedValue({ item: { id: 'i1' }, openingSaved: true });
    writeProductImportRows.mockResolvedValue({ succeeded: 27, failures: [], branchInventoryError: null });
    show({ start: [draftReply()] });
    expect(say('ايه')).toBe(true);
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_saved));
    act(() => push(fileReply()));
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.ask_add));
    expect(say('تمام')).toBe(true);
    await waitFor(() => expect(writeProductImportRows).toHaveBeenCalledTimes(1));
  });
});
