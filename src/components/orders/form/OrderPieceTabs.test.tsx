// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : o?.name !== undefined ? `${k}:${o.name}` : k), i18n: { language: 'ar' } }) }));

import { OrderPieceTabs, piecesInLine, type PieceTab } from './OrderPieceTabs';

afterEach(cleanup);
const piece = (n: number, over: Partial<PieceTab> = {}): PieceTab => ({ name: `ثوب ${n}`, quantity: n, price: 250, ...over });
const show = (over: Partial<React.ComponentProps<typeof OrderPieceTabs>> = {}) => {
  const onSelect = vi.fn(); const onAdd = vi.fn();
  render(<OrderPieceTabs pieces={[piece(1), piece(2)]} selected={0} onSelect={onSelect} onAdd={onAdd} addLabel="تفصيل جديد" {...over} />);
  return { onSelect, onAdd };
};
const buttons = () => [...document.querySelectorAll<HTMLElement>('[data-order-piece]')];

// seen-order-inline-customer-task.md, item 2: the bin is on the chosen piece's button, not on its card.
describe('the chosen piece\'s bin', () => {
  const bins = () => screen.queryAllByRole('button', { name: /^orders\.fit\.remove_piece/ });
  it('on the chosen piece only, named after it; it removes that piece', () => {
    const onRemove = vi.fn();
    show({ selected: 1, canRemove: true, onRemove });
    expect(bins()).toHaveLength(1);
    expect(bins()[0].getAttribute('aria-label')).toBe('orders.fit.remove_piece:ثوب 2');
    expect(bins()[0].closest('[data-order-piece-tab]')!.contains(buttons()[1])).toBe(true);
    fireEvent.click(bins()[0]);
    expect(onRemove).toHaveBeenCalledWith(1);
    expect(buttons()[1].getAttribute('aria-pressed'), 'the bin does not choose').toBe('true');
  });

  it('none with a single piece (canRemove false), and none where nothing is removed (the phone\'s «التفضيلات»)', () => {
    show({ pieces: [piece(1)], canRemove: false, onRemove: vi.fn() });
    expect(bins()).toHaveLength(0);
    cleanup();
    show({ canRemove: true });
    expect(bins()).toHaveLength(0);
  });

  it('the chosen button is wider by the bin; the others keep their width', () => {
    show({ canRemove: true, onRemove: vi.fn() });
    expect(buttons()[0].style.width).toBe('128px');
    expect(buttons()[1].style.width).toBe('96px');
  });

  it('the line counts the bin: three that fit without it do not fit with it', () => {
    expect(piecesInLine(3, 3 * 96 + 2 * 8, 0)).toEqual([0, 1, 2]);
    expect(piecesInLine(3, 3 * 96 + 2 * 8, 0, 32)).toEqual([0, 1]);
  });
});

// seen-order-measure-inline-task.md, phase 2 (ج): the order's pieces are buttons in one line.
describe('the pieces as buttons in one line', () => {
  it('a button for each line: its name, under it the quantity and the price; the chosen one is marked', () => {
    const { onSelect } = show();
    expect(buttons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(buttons()[1].textContent).toContain('ثوب 2');
    expect(buttons()[1].textContent).toContain('2 × 250');
    fireEvent.click(buttons()[1]);
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('«+ تفصيل جديد» adds a piece; «+ خدمة» is what the page gives', () => {
    const { onAdd } = show({ children: <button>خدمة</button> });
    fireEvent.click(screen.getByRole('button', { name: 'تفصيل جديد' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(screen.getByText('خدمة')).toBeTruthy();
  });

  // Women's tailoring at 1024x768: the line beside the views is 323px, the two labelled buttons left less than a piece,
  // and «قطعة 1» lay under «تفصيل جديد».
  describe('a line with no room for a piece beside «+ تفصيل جديد»', () => {
    const sized = (line: number, adds: () => number) => vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const w = this.hasAttribute('data-order-piece-tabs') ? line : this.hasAttribute('data-order-adds') ? adds() : 0;
      return { left: 0, top: 0, right: w, bottom: 48, width: w, height: 48, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const label = () => screen.getByText('تفصيل جديد');

    it('is a «+», its name kept; the piece has its room', () => {
      const spy = sized(323, () => 240);
      show({ pieces: [piece(1)] });
      expect(label().className).toContain('sr-only');
      expect(screen.getByRole('button', { name: 'تفصيل جديد' }).getAttribute('title')).toBe('تفصيل جديد');
      spy.mockRestore();
    });

    it('with more pieces it makes room for the chosen one and «+N»', () => {
      const spy = sized(390, () => 240);
      show({ pieces: [piece(1)] });
      expect(label().className).not.toContain('sr-only');
      cleanup();
      show({ pieces: [1, 2, 3, 4].map((n) => piece(n)) });
      expect(label().className).toContain('sr-only');
      spy.mockRestore();
    });

    it('the services\' list, open in the line, takes the pieces\' place until it closes', () => {
      const spy = sized(323, () => 290);
      show({ pieces: [piece(1)], children: <div data-service-pick="">list</div> });
      expect(buttons()[0].closest('[role="group"]')!.className).toContain('hidden');
      spy.mockRestore();
    });
  });

  it('a piece with a field missing is marked, and says so', () => {
    show({ pieces: [piece(1), piece(2, { bad: true })] });
    expect(buttons()[0].hasAttribute('data-piece-bad')).toBe(false);
    expect(buttons()[1].hasAttribute('data-piece-bad')).toBe(true);
    expect(buttons()[1].textContent).toContain('orders.fit.piece_bad');
    // Not aria-invalid: the save goes to the field, not to this button.
    expect(buttons()[1].hasAttribute('aria-invalid')).toBe(false);
  });

  it('what the line has no room for is a list, «+2»; the chosen one is always in the line', () => {
    const pieces = [1, 2, 3, 4].map((n) => piece(n));
    const { onSelect } = show({ pieces, selected: 3, room: 270 });
    expect(buttons().map((b) => b.getAttribute('data-order-piece'))).toEqual(['0', '3']);
    const more = screen.getByRole('button', { name: 'orders.fit.more_pieces:2' });
    expect(more.textContent).toBe('+2');
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(more);
    const items = screen.getAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual([expect.stringContaining('ثوب 2'), expect.stringContaining('ثوب 3')]);
    fireEvent.click(items[1]);
    expect(onSelect).toHaveBeenCalledWith(2);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('a hidden piece with a field missing marks «+2»', () => {
    show({ pieces: [piece(1), piece(2), piece(3, { bad: true }), piece(4)], room: 270 });
    expect(screen.getByRole('button', { name: /orders\.fit\.more_pieces:2/ }).hasAttribute('data-piece-bad')).toBe(true);
  });

  it('Esc closes the list and not the page', () => {
    show({ pieces: [1, 2, 3, 4].map((n) => piece(n)), room: 270 });
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.more_pieces:2' }));
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    screen.getByRole('menu').dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
  });
});

describe('piecesInLine', () => {
  it('all of them when they fit, or before the line is measured', () => {
    expect(piecesInLine(2, 400, 0)).toEqual([0, 1]);
    expect(piecesInLine(5, 0, 0)).toEqual([0, 1, 2, 3, 4]);
  });
  it('as many as fit beside «+N», never fewer than the chosen one', () => {
    expect(piecesInLine(4, 270, 0)).toEqual([0, 1]);
    expect(piecesInLine(4, 270, 2)).toEqual([0, 2]);
    expect(piecesInLine(4, 60, 2)).toEqual([2]);
  });
});
