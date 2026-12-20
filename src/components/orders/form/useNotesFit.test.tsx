// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' }, t: (k: string) => k }) }));
vi.mock('../../../lib/useElementSize', () => ({ useElementSize: () => ({ w: 1440, h: 805 }) }));

import { OrderInlinePage } from './OrderInlinePage';

/**
 * seen-order-notes-photos-visible-task.md (golden 23, the whole order with nine measurements and preferences): a tall
 * page whose column has no room for the notes with their titles gives them one line; nothing in the column scrolls.
 * jsdom lays nothing out: the column's height and each part's are given here, stacked from the column's top.
 */
const TALL = 180;
const LINE = 38;
let sideH = 688;
const heights = (el: Element) => {
  if (el.hasAttribute('data-order-notes-panel')) return el.getAttribute('data-order-notes-panel') === 'tall' ? TALL : LINE;
  return Number(el.getAttribute('data-h') || 0);
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute('data-order-side') ? sideH : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const side = this.parentElement?.hasAttribute('data-order-side') ? this.parentElement : null;
    let top = 0;
    if (side) for (const c of side.children) { if (c === this) break; top += heights(c); }
    const height = side ? heights(this) : this.hasAttribute('data-order-side') ? sideH : 0;
    return { top, bottom: top + height, height, left: 0, right: 320, width: 320, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); sideH = 688; });

function Page({ card, money }: { card: number; money: number }) {
  return (
    <OrderInlinePage wide tab="pieces" onTab={() => {}} formId="f" saving={false} saveLabel="save" total={10} count={1}
      tabs={[{ key: 'pieces', name: 'pieces' }, { key: 'pay', name: 'pay' }]}
      area={<div />} pieces={<div />} when={<div />} extras={<div />} note={null}
      card={<div data-h={card} />} money={<div data-order-money="" data-h={money} />}
      notes={(compact) => <section data-order-notes-panel={compact ? 'compact' : 'tall'}><textarea aria-label="n" /></section>} />
  );
}
const shape = () => document.querySelector('[data-order-notes-panel]')!.getAttribute('data-order-notes-panel');

describe('the notes have their titles only where the column has the room', () => {
  it('room for them: a line each with its title', () => {
    render(<Page card={200} money={250} />);
    expect(shape()).toBe('tall');
  });

  it('no room (the whole order on 1440x900): one line, and the page itself is not made short', () => {
    render(<Page card={360} money={251} />);
    expect(shape()).toBe('compact');
    // the rest of the page keeps its tall shape: the line over the save is not moved beside it
    expect(document.querySelector('[data-order-actions]')!.getAttribute('data-order-actions')).toBe('');
  });

  it('back to their titles once they fit again, and not while only the one line fits', () => {
    const { rerender } = render(<Page card={360} money={251} />);
    expect(shape()).toBe('compact');
    // 360 + 200 + 38 = 598 of 688: 90 free, the titles need 142 more -- stays one line (no back and forth)
    rerender(<Page card={360} money={200} />);
    expect(shape()).toBe('compact');
    // 300 + 200 + 38 = 538: 150 free -- the titles fit
    rerender(<Page card={300} money={200} />);
    expect(shape()).toBe('tall');
  });

  it('a field being written in keeps its shape; left, the column decides', () => {
    const { rerender } = render(<Page card={300} money={200} />);
    const field = document.querySelector('textarea')!;
    field.focus();
    rerender(<Page card={360} money={251} />);
    expect(shape()).toBe('tall');
    field.blur();
    fireEvent.focusOut(field);
    rerender(<Page card={360} money={251} />);
    expect(shape()).toBe('compact');
  });

  it('a hidden column (a phone\'s other tab) leaves the shape as it was', () => {
    sideH = 0;
    render(<Page card={360} money={251} />);
    expect(shape()).toBe('tall');
  });
});
