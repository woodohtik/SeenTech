// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const confirm = vi.hoisted(() => vi.fn(async () => true));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: unknown) => (o && typeof o === 'object' ? `${k}:${Object.values(o as Record<string, unknown>).join(',')}` : k),
    i18n: { language: 'ar' },
  }),
}));
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm }) }));

import { HistoryView } from './HistoryView';

// seen-salem-chat-round2-task.md, phase 4: each conversation with Salem's picture, its title, time and last
// message («أنت: …» for yours, the tool's title for a reply that is only data); swiping right (Arabic)
// shows a red «حذف» that asks the same question as the trash button, which stays for the keyboard.
class TestPointerEvent extends MouseEvent {
  pointerType: string; pointerId: number;
  constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerType = init.pointerType ?? ''; this.pointerId = init.pointerId ?? 0; }
}
(window as any).PointerEvent ??= TestPointerEvent;

beforeEach(() => { confirm.mockClear(); Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true }); });
afterEach(cleanup);

const now = new Date().toISOString();
const items = [
  { id: 'c1', title: 'وش المتأخر؟', updatedAt: now, lastMessage: { role: 'assistant' as const, text: 'عندك طلبين متأخرين.' } },
  { id: 'c2', title: 'كم بعنا؟', updatedAt: now, lastMessage: { role: 'assistant' as const, text: '', tool: 'getSalesSummary' } },
  { id: 'c3', title: 'شكراً', updatedAt: now, lastMessage: { role: 'user' as const, text: 'شكراً' } },
];
const draw = (onDelete = vi.fn(async () => {})) => render(
  <HistoryView currentId="c9" onList={async () => items} onOpen={vi.fn(async () => {})} onDelete={onDelete} onDone={vi.fn()} />,
);

describe('the conversations list', () => {
  it('Salem\'s picture, the title and the last message', async () => {
    draw();
    const rows = await screen.findAllByRole('listitem');
    expect(rows[0].querySelector('[data-salem-avatar]')).not.toBeNull();
    expect(rows[0]).toHaveTextContent('وش المتأخر؟');
    expect(rows[0]).toHaveTextContent('عندك طلبين متأخرين.');
    expect(rows[1]).toHaveTextContent('ai.card.sales_summary');
    expect(rows[2]).toHaveTextContent('ai.history_you:شكراً');
  });

  it('a swipe right shows «حذف», which asks first and then deletes', async () => {
    const onDelete = vi.fn(async () => {});
    draw(onDelete);
    const row = (await screen.findAllByRole('listitem'))[0];
    const slide = row.querySelector('[data-swipe-row]') as HTMLElement;
    fireEvent.pointerDown(slide, { pointerType: 'touch', pointerId: 1, clientX: 150, clientY: 100 });
    fireEvent.pointerMove(slide, { pointerType: 'touch', pointerId: 1, clientX: 250, clientY: 102 });
    fireEvent.pointerUp(slide, { pointerType: 'touch', pointerId: 1, clientX: 250, clientY: 102 });
    fireEvent.click(within(row).getByText('ai.history_swipe_delete'));
    expect(confirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith('c1'));
  });

  it('a short swipe springs back', async () => {
    draw();
    const row = (await screen.findAllByRole('listitem'))[0];
    const slide = row.querySelector('[data-swipe-row]') as HTMLElement;
    fireEvent.pointerDown(slide, { pointerType: 'touch', pointerId: 1, clientX: 150, clientY: 100 });
    fireEvent.pointerMove(slide, { pointerType: 'touch', pointerId: 1, clientX: 180, clientY: 100 });
    fireEvent.pointerUp(slide, { pointerType: 'touch', pointerId: 1, clientX: 180, clientY: 100 });
    expect(slide.style.transform === '' || slide.style.transform === 'translateX(0px)').toBe(true);
  });

  it('the trash button stays, for the keyboard and screen readers', async () => {
    draw();
    const row = (await screen.findAllByRole('listitem'))[0];
    expect(within(row).getByRole('button', { name: 'ai.history_delete_named:وش المتأخر؟' })).toBeTruthy();
  });
});
