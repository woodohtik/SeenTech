// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: unknown) => (o && typeof o === 'object' ? `${k}:${Object.values(o as Record<string, unknown>).join(',')}` : k),
    i18n: { language: 'ar' },
  }),
}));

import { MessageList, type MessageListProps } from './MessageList';
import type { ChatMessage } from './types';

afterEach(cleanup);
Element.prototype.scrollIntoView = vi.fn(); // not in jsdom

// seen-assistant-salem-chat-task.md, phase 4: the conversation as a chat -- grouped
// bubbles, the day between them, the system line first, Salem's welcome with its
// suggestions, and «وريني وين» under Salem's bubble.

const HOUR = 3_600_000;
const today = new Date(); today.setHours(9, 41, 0, 0);
const t0 = today.getTime();
const yesterday = t0 - 24 * HOUR;

const base: MessageListProps = {
  messages: [], isSending: false, progress: null, notice: null, access: { isAdmin: true, can: () => true },
  onAsk: vi.fn(), onRetry: vi.fn(), onNavigate: vi.fn(), onStartTour: vi.fn(), onRate: async () => true, onCloseRating: vi.fn(),
  userName: 'نعمان', pathname: '/dashboard',
};
const draw = (props: Partial<MessageListProps>) => render(<MemoryRouter><MessageList {...base} {...props} /></MemoryRouter>);
const bubbles = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[data-bubble]')];

describe('the conversation as a chat', () => {
  // seen-salem-employee-task.md, phase 1: talk only -- no suggestions under the welcome.
  it('the system line comes first, then Salem\'s welcome, and no suggestion buttons', () => {
    const { container } = draw({});
    const log = screen.getByRole('log');
    expect(log).toHaveAttribute('aria-live', 'polite');
    const first = log.querySelector('[data-system-chip], [data-bubble]')!;
    expect(first).toHaveAttribute('data-system-chip');
    expect(first).toHaveTextContent('ai.disclaimer');
    const [welcome] = bubbles(container);
    expect(welcome).toHaveAttribute('data-bubble', 'salem');
    expect(welcome).toHaveTextContent('ai.welcome_greeting:نعمان');
    expect(container.querySelector('[data-quick-replies]')).toBeNull();
    expect(within(log).queryAllByRole('button')).toHaveLength(0);
  });

  it('groups a side\'s messages that follow each other: the tail on the first only', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'أ', at: t0 },
      { role: 'user', content: 'ب', at: t0 + 1000 },
      { role: 'assistant', id: 'r1', content: 'ج', at: t0 + 2000 },
    ];
    const { container } = draw({ messages });
    const [, a, b, c] = bubbles(container); // [0] is the welcome
    expect(a).toHaveAttribute('data-tail');
    expect(b).not.toHaveAttribute('data-tail');
    expect(c).toHaveAttribute('data-tail');
    expect(b.className).toContain('mt-[2px]');
    expect(c.className).toContain('mt-[10px]');
  });

  it('a day divider where the day changes: «أمس», then «اليوم»', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'سؤال أمس', at: yesterday },
      { role: 'assistant', id: 'r1', content: 'رد أمس', at: yesterday + 1000 },
      { role: 'user', content: 'سؤال اليوم', at: t0 },
    ];
    const { container } = draw({ messages });
    const days = [...container.querySelectorAll('[data-day-divider]')].map((d) => d.textContent);
    expect(days).toEqual(['ai.day.yesterday', 'ai.day.today']);
  });

  it('your message: ✓ while Salem has not answered, ✓✓ once he has', () => {
    const { container, rerender } = draw({ messages: [{ role: 'user', content: 'كم بعنا؟', at: t0 }], isSending: true, progress: { tool: null } });
    expect(container.querySelector('[data-bubble="me"] [data-ticks]')).toHaveAttribute('data-ticks', 'sent');
    rerender(<MemoryRouter><MessageList {...base} messages={[{ role: 'user', content: 'كم بعنا؟', at: t0 }, { role: 'assistant', id: 'r', content: 'بعتوا', at: t0 }]} /></MemoryRouter>);
    expect(container.querySelector('[data-bubble="me"] [data-ticks]')).toHaveAttribute('data-ticks', 'read');
  });

  it('«يكتب…» as Salem\'s bubble while he prepares the answer', () => {
    draw({ messages: [{ role: 'user', content: 'كم بعنا؟', at: t0 }], isSending: true, progress: { tool: 'getSalesSummary' } });
    expect(screen.getByRole('status', { name: 'ai.thinking' })).toHaveAttribute('data-typing');
  });

  // seen-salem-employee-task.md, phase 1: Salem says the data in words; no list, no page button.
  it('a reply with shop data: the words only, no data list and no button under it', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'كم بعنا اليوم؟', at: t0 },
      { role: 'assistant', id: 'r1', content: 'اليوم 2,340 من 7 فواتير', at: t0, toolResults: [{ name: 'getSalesSummary', result: { totalSales: 2340, invoiceCount: 7 } }] },
    ];
    const { container } = draw({ messages });
    const reply = bubbles(container).at(-1)!;
    expect(reply).toHaveTextContent('اليوم 2,340 من 7 فواتير');
    expect(container.querySelector('[data-tool-message]')).toBeNull();
    expect(container.querySelector('[data-quick-replies]')).toBeNull();
  });

  it('each message Salem wrote is its own bubble', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'وش عندنا اليوم؟', at: t0 },
      { role: 'assistant', id: 'r1', content: 'عندنا 3 طلبات شغالة\n\nطلب 1045 موعده اليوم وباقي عند المعلم', at: t0 },
    ];
    const { container } = draw({ messages });
    const salem = bubbles(container).filter((b) => b.getAttribute('data-bubble') === 'salem');
    expect(salem.at(-2)).toHaveTextContent('عندنا 3 طلبات شغالة');
    expect(salem.at(-1)).toHaveTextContent('طلب 1045 موعده اليوم وباقي عند المعلم');
    // One group: the tail on the first only.
    expect(salem.at(-2)).toHaveAttribute('data-tail');
    expect(salem.at(-1)).not.toHaveAttribute('data-tail');
  });

  it('a tour offer: no buttons -- Salem asks «تبي أوريك وين؟» in words, and «ايه» starts it', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'كيف أضيف عميل؟', at: t0 },
      { role: 'assistant', id: 'r1', content: 'ادخل على العملاء واضغط إضافة عميل\n\nتبي أوريك وين؟', at: t0, toolResults: [{ name: 'guidedTour', result: { topic: 'customers_add', action: 'offer' } }] },
    ];
    const { container } = draw({ messages });
    expect(container.querySelector('[data-quick-replies]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'ai.guided_tour_yes' })).toBeNull();
  });

  it('rating is in the long-press menu, not under the reply', () => {
    const onRate = vi.fn(async () => true);
    const messages: ChatMessage[] = [
      { role: 'user', content: 'هلا', at: t0 },
      { role: 'assistant', id: 'r1', content: 'هلا والله', at: t0 },
    ];
    const { container } = draw({ messages, onRate, onReply: vi.fn() });
    expect(screen.queryByRole('button', { name: 'ai.rate_up' })).toBeNull();
    fireEvent.contextMenu(bubbles(container).at(-1)!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'ai.rate_up' }));
    expect(onRate).toHaveBeenCalledWith('r1', 'up');
  });
});

// seen-salem-employee-task.md, phase 2, item 4: your photo for the item being added shows as a picture in your
// bubble, and Salem's ready line about it as his bubble.
describe('a photo in the chat', () => {
  it('your bubble shows the picture, Salem answers with his line', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'ai.photo_alt', photo: 'data:image/webp;base64,eA==', aside: true, at: t0 },
      { role: 'assistant', content: 'وصلت. هذي لأي صنف؟', aside: true, at: t0 },
    ];
    const { container } = draw({ messages });
    const [, mine, salem] = bubbles(container);
    const img = within(mine).getByRole('img', { name: 'ai.photo_alt' });
    expect(img).toHaveAttribute('src', 'data:image/webp;base64,eA==');
    expect(mine).not.toHaveTextContent('ai.photo_alt');
    expect(salem).toHaveTextContent('وصلت. هذي لأي صنف؟');
  });
});
