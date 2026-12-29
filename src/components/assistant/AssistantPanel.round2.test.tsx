// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: unknown) => (o && typeof o === 'object' ? `${k}:${Object.values(o as Record<string, unknown>).join(',')}` : k),
    i18n: { language: 'ar' },
  }),
}));
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn(async () => true) }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('./inventory/AttachInputs', () => ({ AttachInputs: () => null }));

import { AssistantPanel, type AssistantPanelProps } from './AssistantPanel';
import type { ChatMessage } from './types';

// seen-salem-chat-round2-task.md, items 3, 4, 6, 7 and 9: the message menu where it belongs, replying with
// the bar above the input and the quote in your bubble, search from the header's ⋮, and Escape closing
// the innermost first.
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: query.includes('min-width: 1024px'), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);
Element.prototype.scrollIntoView = vi.fn();

const now = Date.now();
const convo: ChatMessage[] = [
  { role: 'user', content: 'وش الطلبات المتأخرة؟', at: now },
  { role: 'assistant', id: 'r1', content: 'عندك طلبين متأخرين، أحمد وسالم.', at: now },
];
const props = (over: Partial<AssistantPanelProps> = {}): AssistantPanelProps => ({
  mode: 'docked', onClose: vi.fn(), expanded: false, onToggleExpanded: vi.fn(), userName: 'نعمان', pathname: '/dashboard',
  access: { isAdmin: true, can: () => true },
  messages: convo, isSending: false, progress: null, notice: null, announcement: '', input: '', onInputChange: vi.fn(), onSend: vi.fn(), onStop: vi.fn(),
  onRetry: vi.fn(), onStartTour: vi.fn(), remainingToday: 18, onRate: async () => true, onCloseRating: vi.fn(),
  conversationId: 'c1', onDeleteConversation: vi.fn(async () => {}),
  ...over,
});
const draw = (p: AssistantPanelProps) => render(<MemoryRouter><AssistantPanel {...p} /></MemoryRouter>);
const bubbles = () => Array.from(document.querySelectorAll<HTMLElement>('[data-bubble]'));

describe('the message menu', () => {
  it('on your message and Salem\'s finished reply; not on the welcome or a reply being written', () => {
    const { rerender } = draw(props());
    const [welcome, mine, reply] = bubbles();
    expect(within(welcome).queryByRole('button', { name: 'ai.msg_menu' })).toBeNull();
    expect(within(mine).getByRole('button', { name: 'ai.msg_menu' })).toBeTruthy();
    expect(within(reply).getByRole('button', { name: 'ai.msg_menu' })).toBeTruthy();
    rerender(<MemoryRouter><AssistantPanel {...props({ isSending: true, messages: [...convo, { role: 'user', content: 'و؟', at: now }, { role: 'assistant', id: 'r2', content: 'لحظة' }] })} /></MemoryRouter>);
    const writing = bubbles().at(-1)!;
    expect(within(writing).queryByRole('button', { name: 'ai.msg_menu' })).toBeNull();
  });

  it('a right click opens it on a computer', () => {
    draw(props());
    fireEvent.contextMenu(bubbles()[2]);
    expect(screen.getByRole('menu', { name: 'ai.msg_menu' })).toBeTruthy();
  });
});

describe('replying', () => {
  it('«رد» shows the bar above the input, focus goes to it, and the question carries the quote', () => {
    const onSend = vi.fn();
    const { rerender } = draw(props({ onSend }));
    fireEvent.click(within(bubbles()[2]).getByRole('button', { name: 'ai.msg_menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'ai.msg_reply' }));
    const bar = document.querySelector('[data-reply-bar]') as HTMLElement;
    expect(bar).toHaveTextContent('ai.name');
    expect(bar).toHaveTextContent('عندك طلبين متأخرين، أحمد وسالم.');
    expect(screen.getByRole('textbox')).toHaveFocus();
    rerender(<MemoryRouter><AssistantPanel {...props({ onSend, input: 'وش رقم طلب أحمد؟' })} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'ai.send' }));
    expect(onSend).toHaveBeenCalledWith(undefined, { quote: { role: 'assistant', text: 'عندك طلبين متأخرين، أحمد وسالم.' } });
    expect(document.querySelector('[data-reply-bar]')).toBeNull();
  });

  it('× cancels the reply', () => {
    draw(props());
    fireEvent.contextMenu(bubbles()[1]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'ai.msg_reply' }));
    expect(document.querySelector('[data-reply-bar]')).toHaveTextContent('ai.reply_you');
    fireEvent.click(screen.getByRole('button', { name: 'ai.reply_cancel' }));
    expect(document.querySelector('[data-reply-bar]')).toBeNull();
  });

  it('the quote sits in your bubble; pressing it goes to the original', () => {
    const quoted: ChatMessage[] = [...convo, { role: 'user', content: 'وش رقم طلب أحمد؟', at: now, quote: { role: 'assistant', text: 'عندك طلبين متأخرين' } }];
    draw(props({ messages: quoted }));
    const original = document.querySelector<HTMLElement>('[data-msg-index="1"]')!;
    const spy = vi.spyOn(original, 'scrollIntoView');
    fireEvent.click(screen.getByRole('button', { name: 'ai.quote_jump: ai.name' }));
    expect(spy).toHaveBeenCalled();
    expect(original.hasAttribute('data-flash')).toBe(true);
  });
});

describe('search and the header\'s ⋮', () => {
  it('⋮ has search and about Salem only (seen-salem-employee-task.md, phase 2: one conversation that goes on); the header becomes the search box', () => {
    draw(props());
    expect(screen.queryByRole('button', { name: 'ai.history' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ai.more_menu' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['ai.search_chat', 'ai.profile_open']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'ai.search_chat' }));
    const box = screen.getByRole('searchbox');
    expect(box).toHaveFocus();
    fireEvent.change(box, { target: { value: 'احمد' } });
    expect(screen.getByRole('status')).toHaveTextContent('ai.search_count:1,1');
    expect(document.querySelectorAll('mark[data-hit]')).toHaveLength(1);
    expect(document.querySelector('mark[data-current]')).toHaveTextContent('أحمد');
  });

  it('Escape: the search first, then the reply, then the chat', () => {
    const onClose = vi.fn();
    draw(props({ onClose }));
    fireEvent.contextMenu(bubbles()[1]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'ai.msg_reply' }));
    fireEvent.click(screen.getByRole('button', { name: 'ai.more_menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'ai.search_chat' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(document.querySelector('[data-reply-bar]')).not.toBeNull();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(document.querySelector('[data-reply-bar]')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the enter animation', () => {
  it('only for messages that arrive now, not a reopened conversation', () => {
    const { rerender } = draw(props());
    expect(document.querySelectorAll('.sc-enter')).toHaveLength(0);
    rerender(<MemoryRouter><AssistantPanel {...props({ messages: [...convo, { role: 'user', content: 'شكراً', at: now }] })} /></MemoryRouter>);
    expect(document.querySelectorAll('.sc-enter')).toHaveLength(1);
  });
});
