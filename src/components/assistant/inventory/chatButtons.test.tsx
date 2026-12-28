// @vitest-environment jsdom
import React, { useCallback, useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../../i18n/locales/ar.json';

// seen-salem-chat-buttons-task.md, phases 2 and 3: Salem's draft is words in his bubble, its buttons under it;
// a press is your message, «يكتب…», and «تم، انضاف…» only once the save worked -- one item however it is
// pressed. The saves are the add screens' own (mocked here at the database's edge), in the page.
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
import { CardFlowContext, useCardFlow } from './useCardFlow';
import { rememberImportFile } from './importFile';
import { useSalemEdit } from '../../Inventory/salemEdit';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => { createInventoryItem.mockReset(); writeProductImportRows.mockReset(); reportCardOutcome.mockReset(); });
afterEach(cleanup);
Element.prototype.scrollIntoView = vi.fn();

const A = ar.ai.inventory;
const draft = { name: 'ياباني أبيض', kind: 'fabric', unit: 'meter', pricePerUnit: 45, openingQuantity: 20, taxType: 'inclusive', minThreshold: 0, supplierName: 'الأمل' };
const draftReply = (id = 'r1', extra: Partial<typeof draft> = {}): ChatMessage => ({
  role: 'assistant', id, at: Date.now(), content: 'جهزته لك، راجعه واضغط احفظ.',
  toolResults: [{ name: 'draftInventoryItem', live: true, result: { ready: true, missing: [], draft: { ...draft, ...extra } } }],
});
const all: AssistantAccess = { isAdmin: true, can: () => true };
let latest: ChatMessage[] = [];
let typed: ((text: string) => boolean) | null = null;

/** The chat's own state and controller around the real list, as SeenAIFab wires them. */
function Chat({ start, access = all, sending = false }: { start: ChatMessage[]; access?: AssistantAccess; sending?: boolean }) {
  const [messages, setMessages] = useState<ChatMessage[]>(start);
  const record = useCallback((id: string, i: number, o: any) => setMessages((p) => withOutcome(p, id, i, o)), []);
  const flow = useCardFlow(setMessages, record, A.reply_failed);
  latest = messages;
  typed = flow.typed;
  return (
    <CardFlowContext.Provider value={flow}>
      <MessageList messages={messages} isSending={sending} progress={null} notice={null} access={access}
        onAsk={vi.fn()} onRetry={vi.fn()} onNavigate={vi.fn()} onStartTour={vi.fn()} onRate={async () => true} onCloseRating={vi.fn()} pathname="/orders" />
    </CardFlowContext.Provider>
  );
}
const show = (props: React.ComponentProps<typeof Chat>) => render(<MemoryRouter initialEntries={['/orders']}><Routes><Route path="/orders" element={<Chat {...props} />} /><Route path="/inventory" element={<InventoryScreen />} /></Routes></MemoryRouter>);
function InventoryScreen() {
  const { edit } = useSalemEdit();
  return <button type="button" data-testid="add-form" onClick={() => edit?.onSaved({ id: 'i2' })}>{edit?.form.name}|{edit?.form.pricePerUnit}</button>;
}
const salemBubbles = () => [...document.querySelectorAll<HTMLElement>('[data-bubble="salem"]')];
const myBubbles = () => [...document.querySelectorAll<HTMLElement>('[data-bubble="me"]')];
const button = (name: string) => screen.getByRole('button', { name });

describe('the draft: words in the bubble, buttons under it', () => {
  it('the lines that matter -- the price with its tax in the add screen\'s words, unit, quantity, supplier -- and no default', () => {
    show({ start: [draftReply()] });
    const bubble = salemBubbles().at(-1)!;
    expect(bubble).toHaveTextContent('ياباني أبيض');
    expect(bubble).toHaveTextContent(`${ar.inventory.selling_price_per_meter}: `);
    expect(bubble).toHaveTextContent(A.tax_note_inclusive);
    expect(bubble).toHaveTextContent(`${A.quantity}: 20`);
    expect(bubble).toHaveTextContent(`${A.supplier}: الأمل`);
    for (const hidden of [A.sku, A.barcode, A.min, A.auto]) expect(bubble).not.toHaveTextContent(hidden);
  });

  it('no button inside the bubble; «احفظ» «عدّل» «إلغاء» under it, 44px, as wide as it', () => {
    show({ start: [draftReply()] });
    const bubble = salemBubbles().at(-1)!;
    expect(bubble.querySelector('button')).toBeNull();
    expect(bubble.className).toContain('w-[80%]');
    const group = screen.getByRole('group', { name: A.actions_label });
    expect(group).toHaveAttribute('data-quick-replies', 'buttons');
    expect(group.className).toContain('w-[80%]');
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([A.save, A.edit, A.cancel]);
    expect(within(group).getAllByRole('button')[0].className).toContain('min-h-11');
    expect(createInventoryItem).not.toHaveBeenCalled();
  });

  it('without inventory.create: no buttons', () => {
    show({ start: [draftReply()], access: { isAdmin: false, can: (p) => p !== 'inventory.create' } });
    expect(screen.queryByRole('group', { name: A.actions_label })).toBeNull();
  });

  it('a newer draft: the older one\'s buttons go', () => {
    show({ start: [draftReply('r1'), draftReply('r2', { pricePerUnit: 50 })] });
    expect(screen.getAllByRole('group', { name: A.actions_label })).toHaveLength(1);
    expect(salemBubbles().at(-1)!.nextElementSibling).toHaveAttribute('data-quick-replies', 'buttons');
  });

  it('while Salem writes: the buttons are off', () => {
    show({ start: [draftReply()], sending: true });
    expect(button(A.save)).toBeDisabled();
  });

  it('from history (not live): words, no buttons, and the old-draft line under it', () => {
    const old = draftReply();
    old.toolResults![0].live = false;
    show({ start: [old] });
    expect(screen.queryByRole('group', { name: A.actions_label })).toBeNull();
    expect(screen.getByText(A.old_draft)).toBeTruthy();
  });
});

describe('a press is a message: «انضاف» only after the save', () => {
  it('«احفظ»: the buttons go, your «احفظ», «يكتب…», then «تم، انضاف…» with «افتح المخزون»', async () => {
    let finish!: (v: unknown) => void;
    createInventoryItem.mockImplementation(() => new Promise((r) => { finish = r; }));
    show({ start: [draftReply()] });
    fireEvent.click(button(A.save));
    await waitFor(() => expect(createInventoryItem).toHaveBeenCalled());
    expect(screen.queryByRole('group', { name: A.actions_label })).toBeNull();
    expect(myBubbles().at(-1)).toHaveTextContent(A.save);
    expect(document.querySelector('[data-typing]')).not.toBeNull();
    expect(document.body.textContent).not.toContain('تم، انضاف');
    await act(async () => { finish({ item: { id: 'i1' }, openingSaved: true }); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent('تم، انضاف «ياباني أبيض» للمخزون.'));
    expect(document.querySelector('[data-typing]')).toBeNull();
    expect(button(A.open_inventory)).toBeTruthy();
    const [, form] = createInventoryItem.mock.calls[0];
    expect(form).toMatchObject({ name: 'ياباني أبيض', category: 'fabric', pricePerUnit: 45, openingBalance: 20 });
    // Kept on the draft; Salem reads the press and the answer as messages, not the note again.
    const tool = latest[0].toolResults![0];
    expect(tool.outcome).toMatchObject({ status: 'saved', inChat: true });
    expect(requestContent(latest[0])).not.toContain('انحفظ');
    expect(latest.slice(1).map((m) => [m.role, m.content, Boolean(m.local)])).toEqual([['user', A.save, true], ['assistant', 'تم، انضاف «ياباني أبيض» للمخزون.', true]]);
  });

  it('«احفظ» twice fast, or a press and «احفظ» typed: one item', async () => {
    let finish!: (v: unknown) => void;
    createInventoryItem.mockImplementation(() => new Promise((r) => { finish = r; }));
    show({ start: [draftReply()] });
    const save = button(A.save);
    fireEvent.click(save);
    fireEvent.click(save);
    expect(typed!(A.save)).toBe(false); // nothing shown to press: it goes to Salem as words
    await waitFor(() => expect(createInventoryItem).toHaveBeenCalled());
    await act(async () => { finish({ item: { id: 'i1' }, openingSaved: true }); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent('تم، انضاف'));
    expect(typed!(A.save)).toBe(false);
    expect(createInventoryItem).toHaveBeenCalledTimes(1);
    expect(myBubbles().filter((b) => b.textContent?.includes(A.save))).toHaveLength(1);
  });

  it('«احفظ» typed alone while the buttons show: the same as the press; other words are not', async () => {
    createInventoryItem.mockResolvedValue({ item: { id: 'i1' }, openingSaved: true });
    show({ start: [draftReply()] });
    expect(typed!('احفظه لو سمحت')).toBe(false);
    await act(async () => { expect(typed!(` ${A.save} `)).toBe(true); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent('تم، انضاف'));
    expect(createInventoryItem).toHaveBeenCalledTimes(1);
  });

  it('the save fails (offline): no «انضاف», «ما انحفظ…» with the reason, and the buttons come back under it', async () => {
    createInventoryItem.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    show({ start: [draftReply()] });
    await act(async () => { fireEvent.click(button(A.save)); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_failed));
    expect(document.body.textContent).not.toContain('تم، انضاف');
    expect(salemBubbles().at(-1)!.nextElementSibling).toHaveAttribute('data-quick-replies', 'buttons');
    expect(latest[0].toolResults![0].outcome).toBeUndefined();
    createInventoryItem.mockResolvedValueOnce({ item: { id: 'i1' }, openingSaved: true });
    await act(async () => { fireEvent.click(button(A.save)); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent('تم، انضاف'));
    expect(createInventoryItem).toHaveBeenCalledTimes(2);
  });

  it('«إلغاء»: «تمام، ما حفظت شي.», nothing saved', async () => {
    show({ start: [draftReply()] });
    await act(async () => { fireEvent.click(button(A.cancel)); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_cancelled));
    expect(createInventoryItem).not.toHaveBeenCalled();
    expect(latest[0].toolResults![0].outcome).toMatchObject({ status: 'cancelled' });
  });

  it('«عدّل»: Salem asks what to change, with «افتح شاشة الإضافة» under it -- that screen\'s save ends the draft', async () => {
    show({ start: [draftReply()] });
    await act(async () => { fireEvent.click(button(A.edit)); });
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent(A.reply_edit));
    expect(screen.queryByRole('group', { name: A.actions_label })).toBeNull();
    expect(createInventoryItem).not.toHaveBeenCalled();
    fireEvent.click(button(A.open_add_screen));
    const form = await screen.findByTestId('add-form');
    expect(form.textContent).toBe('ياباني أبيض|45');
  });
});

describe('the file: the same, «أضف 27 صنف» and «إلغاء»', () => {
  const raw: any[][] = [['الاسم', 'سعر البيع', 'التصنيف', 'SKU']];
  for (let i = 1; i <= 30; i++) raw.push([`منتج ${i}`, i === 28 || i === 29 ? '' : 10 + i, 'جاهز', i === 30 ? '111' : '']);
  rememberImportFile('f-30', 'منتجات.xlsx', { headerRow: raw[0].map(String), raw });
  const fileReply: ChatMessage = {
    role: 'assistant', id: 'r9', at: Date.now(), content: 'جهزت الملف.',
    toolResults: [{ name: 'draftInventoryImport', live: true, result: { ready: true, fileId: 'f-30', columnOverrides: {}, defaults: {}, skipInvalid: true } }],
  };

  it('the count, the first 5 and «و22 غيرها», the rows that will not go and why; buttons under it', async () => {
    show({ start: [fileReply] });
    const add = await screen.findByRole('button', { name: 'أضف 27 صنف' });
    const bubble = salemBubbles().at(-1)!;
    expect(bubble).toHaveTextContent('يضيف 27 صنف');
    expect(bubble).toHaveTextContent('منتج 5');
    expect(bubble).not.toHaveTextContent('منتج 6،');
    expect(bubble).toHaveTextContent('و22 غيرها');
    expect(bubble).toHaveTextContent(A.import_skipped);
    expect(bubble.querySelector('table')).toBeNull();
    expect(within(bubble).getAllByRole('button').map((b) => b.textContent)).toEqual([ar.ai.show_all]); // «اعرض الباقي» only (3 skipped rows show whole)
    expect(add.closest('[data-bubble]')).toBeNull();
  });

  it('«أضف»: once, then «تم، انضاف 26 صنف.» and what did not go', async () => {
    writeProductImportRows.mockResolvedValue({ succeeded: 26, failures: [{ rowNumber: 5, name: 'منتج 4', skuText: '', reason: 'رفضته القاعدة' }], branchInventoryError: null });
    show({ start: [fileReply] });
    const add = await screen.findByRole('button', { name: 'أضف 27 صنف' });
    await act(async () => { fireEvent.click(add); fireEvent.click(add); });
    // seen-salem-employee-task.md: each paragraph is its own bubble, the next one after «يكتب…».
    await waitFor(() => expect(salemBubbles().map((b) => b.textContent).join(' ')).toContain('تم، انضاف 26 صنف.'));
    await waitFor(() => expect(salemBubbles().at(-1)).toHaveTextContent('منتج 4'), { timeout: 4000 });
    expect(writeProductImportRows).toHaveBeenCalledTimes(1);
    expect(writeProductImportRows.mock.calls[0][1]).toHaveLength(27);
  });
});
