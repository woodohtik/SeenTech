// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { Bubble, TimeSpace } from './Bubble';
import { Markdown } from '../parts';
import { MemoryRouter } from 'react-router-dom';
import { ToolMessage } from './ToolMessage';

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

  // seen-salem-chat-buttons-task.md, phase 1: the time no longer floats (it went 2px out of the bubble on a line of
  // its own); it sits in the corner and the last line of text keeps its room.
  it('the time in the corner: 4px from the bottom, 8px from the end, never selected', () => {
    const { container } = render(<Bubble from="salem" first time="9:42 ص">نص<TimeSpace /></Bubble>);
    const time = container.querySelector('[data-bubble-time]')!;
    for (const c of ['absolute', 'bottom-[4px]', 'end-[8px]', 'select-none']) expect(time.className, c).toContain(c);
    expect(time.className).not.toContain('float-end');
  });

  it('the room on the last line: the time\'s own width + 8px, hidden, no text', () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 61.2 } as DOMRect);
    const { container } = render(<Bubble from="me" first time="9:42 ص" ticks="read">نص<TimeSpace /></Bubble>);
    const space = container.querySelector<HTMLElement>('[data-time-space]')!;
    expect(space.style.width).toBe('70px');
    expect(space.getAttribute('aria-hidden')).toBe('true');
    expect(space.textContent).toBe('');
    expect(space.className).toContain('select-none');
    rect.mockRestore();
  });

  it('no room outside a bubble, nor in one without a time', () => {
    const { container, rerender } = render(<TimeSpace />);
    expect(container.querySelector('[data-time-space]')).toBeNull();
    rerender(<Bubble from="salem" first>نص<TimeSpace /></Bubble>);
    expect(container.querySelector('[data-time-space]')).toBeNull();
  });

  it('a bubble with nothing to put the room on keeps 18px under it', () => {
    const { container } = render(<Bubble from="me" first time="9:42 ص"><div>ملف</div></Bubble>);
    expect(container.querySelector('[data-bubble]')!.className).toContain('[&:not(:has([data-time-space]))]:pb-[26px]');
  });

  it('in Salem\'s text: the last paragraph only; a list last keeps none', () => {
    const { container, rerender } = render(<MemoryRouter><Bubble from="salem" first time="9:42"><Markdown source={'أول\n\nآخر'} timeSpace /></Bubble></MemoryRouter>);
    const ps = container.querySelectorAll('p');
    expect(ps[0].querySelector('[data-time-space]')).toBeNull();
    expect(ps[1].lastElementChild).toHaveAttribute('data-time-space');
    rerender(<MemoryRouter><Bubble from="salem" first time="9:42"><Markdown source={'قائمة:\n\n- أ\n- ب'} timeSpace /></Bubble></MemoryRouter>);
    expect(container.querySelector('[data-time-space]')).toBeNull();
  });

  it('in the data lines: inside the last line itself', () => {
    const { container } = render(
      <Bubble from="salem" first time="9:42"><ToolMessage name="getSalesSummary" result={{ totalSales: 2340, invoiceCount: 7 }} timeSpace /></Bubble>,
    );
    const spaces = container.querySelectorAll('[data-time-space]');
    expect(spaces).toHaveLength(1);
    const lines = container.querySelectorAll('[data-tool-message] span.block');
    expect(lines[lines.length - 1].lastElementChild).toBe(spaces[0]);
  });
});
