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
  it('the system line comes first, then Salem\'s welcome with the suggestions as buttons', () => {
    const onAsk = vi.fn();
    const { container } = draw({ onAsk });
    const log = screen.getByRole('log');
    expect(log).toHaveAttribute('aria-live', 'polite');
    const first = log.querySelector('[data-system-chip], [data-bubble]')!;
    expect(first).toHaveAttribute('data-system-chip');
    expect(first).toHaveTextContent('ai.disclaimer');
    const [welcome] = bubbles(container);
    expect(welcome).toHaveAttribute('data-bubble', 'salem');
    expect(welcome).toHaveTextContent('ai.welcome_greeting:نعمان');
    const chips = within(container.querySelector('[data-quick-replies="chips"]')!).getAllByRole('button');
    expect(chips.length).toBeGreaterThan(0);
    fireEvent.click(chips[0]);
    expect(onAsk).toHaveBeenCalledWith(chips[0].textContent);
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

  it('round 2, item 10: the data is lines inside Salem\'s bubble (no card), and the page button under it', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'كم بعنا اليوم؟', at: t0 },
      { role: 'assistant', id: 'r1', content: 'بعتوا اليوم 2,340 ريال.', at: t0, toolResults: [{ name: 'getSalesSummary', result: { totalSales: 2340, totalRevenueCollected: 2340, date: '2026-12-24' } }] },
    ];
    const { container } = draw({ messages });
    const reply = bubbles(container).at(-1)!;
    expect(reply.querySelector('[data-tool-message="getSalesSummary"]')).not.toBeNull();
    expect(reply.querySelector('section, h4')).toBeNull();
    const under = container.querySelector('[data-quick-replies="buttons"]');
    expect(under).not.toBeNull();
    expect(reply.contains(under)).toBe(false);
  });

  it('«وريني وين» and «لا، تمام» under Salem\'s bubble start the same guided tour', () => {
    const onStartTour = vi.fn();
    const messages: ChatMessage[] = [
      { role: 'user', content: 'كيف أضيف عميل؟', at: t0 },
      { role: 'assistant', id: 'r1', content: 'سهلة: من «العملاء» اضغط «عميل جديد».', at: t0, toolResults: [{ name: 'guidedTour', result: { topic: 'customers_add', action: 'offer' } }] },
    ];
    const { container } = draw({ messages, onStartTour });
    const replies = container.querySelector('[data-quick-replies="buttons"]')!;
    expect(bubbles(container).at(-1)!.contains(replies)).toBe(false);
    fireEvent.click(within(replies as HTMLElement).getByRole('button', { name: 'ai.guided_tour_yes' }));
    expect(onStartTour).toHaveBeenCalledWith('customers_add');
  });
});
