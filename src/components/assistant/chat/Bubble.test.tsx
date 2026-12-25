// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { Bubble } from './Bubble';

afterEach(cleanup);

// seen-assistant-salem-chat-task.md, item 4 and phase 4: your message on the left (the
// inline end in Arabic) in light green with its tick; Salem's on the right, white; the
// tail on the first bubble of a group only; the time inside, at the bottom.
describe('a chat bubble', () => {
  it('yours: at the end side, green, with ✓ once sent and ✓✓ once Salem starts answering', () => {
    const { container, rerender } = render(<Bubble from="me" first time="9:42 ص" ticks="sent">كم بعنا اليوم؟</Bubble>);
    const bubble = container.querySelector('[data-bubble="me"]')!;
    expect(bubble.className).toContain('self-end');
    expect(bubble.className).toContain('bg-[var(--sc-out)]');
    expect(bubble.querySelector('[data-ticks="sent"]')).toHaveAttribute('aria-label', 'ai.tick_sent');
    rerender(<Bubble from="me" first time="9:42 ص" ticks="read">كم بعنا اليوم؟</Bubble>);
    expect(container.querySelector('[data-ticks="read"]')).toHaveAttribute('aria-label', 'ai.tick_read');
    expect(screen.getByText('ai.you_said')).toHaveClass('sr-only');
  });

  it('Salem\'s: at the start side, white, no ticks', () => {
    const { container } = render(<Bubble from="salem" first time="9:42 ص">بعتوا اليوم 2,340 ريال.</Bubble>);
    const bubble = container.querySelector('[data-bubble="salem"]')!;
    expect(bubble.className).toContain('self-start');
    expect(bubble.className).toContain('bg-[var(--sc-in)]');
    expect(container.querySelector('[data-ticks]')).toBeNull();
    expect(screen.getByText('ai.salem_said')).toHaveClass('sr-only');
  });

  it('the tail on the first of a group only', () => {
    const { container, rerender } = render(<Bubble from="salem" first>أ</Bubble>);
    expect(container.querySelector('[data-bubble]')).toHaveAttribute('data-tail');
    rerender(<Bubble from="salem" first={false}>ب</Bubble>);
    expect(container.querySelector('[data-bubble]')).not.toHaveAttribute('data-tail');
  });

  it('the time inside the bubble, and the chat apps\' sizes (item 1)', () => {
    const { container } = render(<Bubble from="me" first time="9:42 ص" ticks="sent">نص</Bubble>);
    const bubble = container.querySelector('[data-bubble]')!;
    expect(bubble.querySelector('[data-bubble-time]')).toHaveTextContent('9:42 ص');
    for (const c of ['max-w-[80%]', 'rounded-[7.5px]', 'pt-[6px]', 'pr-[9px]', 'pb-[8px]', 'pl-[7px]', 'text-[15px]', 'leading-[20px]']) {
      expect(bubble.className, c).toContain(c);
    }
    expect(bubble.querySelector('[data-bubble-time]')!.className).toContain('text-[11px]');
  });
});
