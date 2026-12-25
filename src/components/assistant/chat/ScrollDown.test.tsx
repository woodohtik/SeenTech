// @vitest-environment jsdom
import React, { useRef } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScrollDownButton, useScrollDown } from './ScrollDown';

// seen-salem-chat-round2-task.md, item 5: the button shows past 120px from the end, counts the replies
// that finished meanwhile, and goes to the end.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { count?: number }) => (o?.count !== undefined ? `${k}:${o.count}` : k) }) }));
afterEach(cleanup);

function Probe({ replies }: { replies: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const s = useScrollDown(ref, replies);
  return (
    <div>
      <div data-testid="log" ref={ref} onScroll={s.measure} />
      {s.away && <ScrollDownButton unseen={s.unseen} onClick={s.toEnd} />}
    </div>
  );
}

const at = (el: HTMLElement, fromEnd: number) => {
  Object.defineProperty(el, 'scrollHeight', { value: 2000, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: 500, configurable: true });
  el.scrollTop = 1500 - fromEnd;
  fireEvent.scroll(el);
};

describe('the scroll-down button', () => {
  it('120px from the end: none; 121px: there', () => {
    render(<Probe replies={2} />);
    at(screen.getByTestId('log'), 120);
    expect(screen.queryByRole('button')).toBeNull();
    at(screen.getByTestId('log'), 121);
    expect(screen.getByRole('button', { name: 'ai.scroll_down' })).toBeTruthy();
  });

  it('counts the replies that finished while away, and goes to the end', () => {
    const { rerender } = render(<Probe replies={2} />);
    const log = screen.getByTestId('log');
    at(log, 400);
    rerender(<Probe replies={3} />);
    rerender(<Probe replies={4} />);
    expect(screen.getByRole('button').getAttribute('aria-label')).toContain('ai.scroll_down_new:2');
    expect(screen.getByText('2')).toBeTruthy();
    act(() => { fireEvent.click(screen.getByRole('button')); });
    expect(log.scrollTop).toBe(2000);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
