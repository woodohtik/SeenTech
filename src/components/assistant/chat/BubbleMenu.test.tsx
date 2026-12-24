// @vitest-environment jsdom
import React, { useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BubbleMenu } from './BubbleMenu';

// seen-salem-chat-round2-task.md, item 4: the message menu is «رد» and «نسخ» only, a real menu --
// arrow keys move between them, Escape closes it and puts focus back where it was.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => ({ 'ai.msg_reply': 'رد', 'ai.msg_copy': 'نسخ', 'ai.msg_menu': 'خيارات الرسالة' } as Record<string, string>)[k] ?? k }) }));
afterEach(cleanup);

function Harness({ onReply = vi.fn(), onCopy = vi.fn() }: { onReply?: () => void; onCopy?: () => void }) {
  const [open, setOpen] = useState(true);
  const back = useRef<HTMLButtonElement>(null);
  return (
    <div>
      <button ref={back} type="button">opener</button>
      <span data-testid="state">{open ? 'open' : 'closed'}</span>
      {open && <BubbleMenu side="me" onReply={onReply} onCopy={onCopy} onClose={() => setOpen(false)} returnFocus={back} />}
    </div>
  );
}

describe('BubbleMenu', () => {
  it('a menu of «رد» and «نسخ», the first focused', () => {
    render(<Harness />);
    const menu = screen.getByRole('menu', { name: 'خيارات الرسالة' });
    const items = screen.getAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual(['رد', 'نسخ']);
    expect(menu.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(items[0]);
  });

  it('the arrow keys move between the items, round', () => {
    render(<Harness />);
    const [reply, copy] = screen.getAllByRole('menuitem');
    fireEvent.keyDown(reply, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(copy);
    fireEvent.keyDown(copy, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(reply);
    fireEvent.keyDown(reply, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(copy);
  });

  it('Escape closes it, focus goes back, and the panel does not hear it', () => {
    const panel = vi.fn();
    document.addEventListener('keydown', panel);
    render(<Harness />);
    fireEvent.keyDown(screen.getAllByRole('menuitem')[0], { key: 'Escape' });
    expect(screen.getByTestId('state').textContent).toBe('closed');
    expect(document.activeElement?.textContent).toBe('opener');
    expect(panel).not.toHaveBeenCalled();
    document.removeEventListener('keydown', panel);
  });

  it('«رد» replies and «نسخ» copies, each closing the menu', () => {
    const onReply = vi.fn();
    const onCopy = vi.fn();
    const { unmount } = render(<Harness onReply={onReply} onCopy={onCopy} />);
    fireEvent.click(screen.getByRole('menuitem', { name: 'رد' }));
    expect(onReply).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('state').textContent).toBe('closed');
    unmount();
    render(<Harness onReply={onReply} onCopy={onCopy} />);
    fireEvent.click(screen.getByRole('menuitem', { name: 'نسخ' }));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it('a press outside closes it', () => {
    render(<Harness />);
    fireEvent.pointerDown(document.body);
    expect(screen.getByTestId('state').textContent).toBe('closed');
  });
});
