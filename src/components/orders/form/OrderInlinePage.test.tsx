// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' }, t: (k: string, o?: Record<string, unknown>) => (o?.meters !== undefined ? `${k}:${o.meters}` : k) }) }));
let room = { w: 1000, h: 900 };
vi.mock('../../../lib/useElementSize', () => ({ useElementSize: () => room }));

import { OrderInlinePage, OrderInlineNote, NOTES_ROOM, TopLineField, useOrderFit } from './OrderInlinePage';

afterEach(() => { cleanup(); room = { w: 1000, h: 900 }; });

function CardFabric() {
  const { compact, meters } = useOrderFit();
  return <p data-testid="card">{compact && typeof meters === 'number' ? `fabric:${meters.toFixed(2)}` : 'card'}</p>;
}

function Page({ wide, tab = 'pieces', meters, note, when }: { wide: boolean; tab?: 'pieces' | 'pay'; meters?: number | null; note?: React.ReactNode; when?: React.ReactNode }) {
  return (
    <OrderInlinePage wide={wide} tab={tab} onTab={() => {}} formId="f" saving={false} saveLabel="save" total={10} count={1}
      tabs={[{ key: 'pieces', name: 'pieces' }, { key: 'pay', name: 'pay' }]}
      area={<div data-testid="area" />} pieces={<div data-testid="pieces" />} card={<CardFabric />} when={when ?? <div data-testid="when" />}
      money={<div data-order-money="" />} extras={<div data-testid="extras" />} meters={meters}
      notes={(compact) => <section data-order-notes-panel={compact ? 'compact' : 'tall'} />}
      note={note ?? <OrderInlineNote missing={false} meters={meters} />} />
  );
}
const panel = () => document.querySelector('[data-order-notes-panel]')!;
const shown = (el: Element | null) => !!el && !el.closest('[hidden]');

// seen-order-notes-photos-visible-task.md: the notes and the photos under the payment box.
describe('the notes and the photos on the order\'s page', () => {
  it('from 900px: in the column, right after the payment and before «حفظ الطلب»', () => {
    render(<Page wide />);
    const side = document.querySelector('[data-order-side]')!;
    const parts = [...side.children].map((c) => (c.hasAttribute('data-order-money') ? 'money' : c.hasAttribute('data-order-notes-panel') ? 'notes' : 'card'));
    expect(parts).toEqual(['card', 'money', 'notes']);
    expect(side.compareDocumentPosition(document.querySelector('[data-order-save]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelectorAll('[data-order-notes-panel]')).toHaveLength(1);
  });

  it('under 900px: in the payment tab under the payment, not with the pieces', () => {
    render(<Page wide={false} tab="pieces" />);
    expect(shown(panel())).toBe(false);
    expect(panel().previousElementSibling!.hasAttribute('data-order-money')).toBe(true);
    cleanup();
    render(<Page wide={false} tab="pay" />);
    expect(shown(panel())).toBe(true);
  });

  it('the shape comes from the room the page has: tall from 800px of window on a computer, 700px on a phone', () => {
    room = { w: 1000, h: NOTES_ROOM.wide };
    render(<Page wide />);
    expect(panel().getAttribute('data-order-notes-panel')).toBe('tall');
    cleanup();
    room = { w: 1000, h: NOTES_ROOM.wide - 1 };
    render(<Page wide />);
    expect(panel().getAttribute('data-order-notes-panel')).toBe('compact');
    cleanup();
    room = { w: 390, h: NOTES_ROOM.narrow };
    render(<Page wide={false} tab="pay" />);
    expect(panel().getAttribute('data-order-notes-panel')).toBe('tall');
    cleanup();
    room = { w: 390, h: NOTES_ROOM.narrow - 1 };
    render(<Page wide={false} tab="pay" />);
    expect(panel().getAttribute('data-order-notes-panel')).toBe('compact');
    // not yet laid out: tall
    cleanup();
    room = { w: 0, h: 0 };
    render(<Page wide />);
    expect(panel().getAttribute('data-order-notes-panel')).toBe('tall');
  });

  it('the estimated fabric: over «حفظ الطلب» in a tall column, in the piece\'s card in a short one', () => {
    render(<Page wide meters={3.8} />);
    expect(document.querySelector('[data-measure-fabric]')).toBeTruthy();
    expect(document.querySelector('[data-testid="card"]')!.textContent).toBe('card');
    cleanup();
    room = { w: 1000, h: NOTES_ROOM.wide - 100 };
    render(<Page wide meters={3.8} />);
    expect(document.querySelector('[data-measure-fabric]')).toBeNull();
    expect(document.querySelector('[data-testid="card"]')!.textContent).toBe('fabric:3.80');
  });

  it('what is missing still shows over the save in a short column', () => {
    room = { w: 1000, h: NOTES_ROOM.wide - 100 };
    render(<OrderInlineNote missing meters={3.8} />);
    expect(document.querySelector('[role="alert"]')!.textContent).toBe('orders.fill_required_fields');
  });
});

// The run of golden 23 on 0098c77a: four pieces, the tax and «نقدي + شبكة» at 1366x657 left the column 38px short, and
// 29px in a phone's «الدفع» at 360x640. On a short page the room comes from what is around the notes, not from them.
describe('a short page makes the room for the one line of notes', () => {
  const short = (wide: boolean) => { room = { w: wide ? 1000 : 390, h: (wide ? NOTES_ROOM.wide : NOTES_ROOM.narrow) - 1 }; };

  it('on a computer the line over «حفظ الطلب» goes beside it; a tall column keeps it over it', () => {
    short(true);
    render(<Page wide note={<OrderInlineNote missing={false} filled="who" />} />);
    const actions = document.querySelector('[data-order-actions]')!;
    expect(actions.getAttribute('data-order-actions')).toBe('row');
    expect(actions.querySelector('[data-order-save]')!.previousElementSibling!.textContent).toBe('who');
    cleanup();
    room = { w: 1000, h: NOTES_ROOM.wide };
    render(<Page wide note={<OrderInlineNote missing={false} filled="who" />} />);
    expect(document.querySelector('[data-order-actions]')!.getAttribute('data-order-actions')).toBe('');
  });

  it('a line with nothing in it takes no room (the fabric is in the card)', () => {
    short(true);
    render(<Page wide meters={3.8} />);
    expect(document.querySelector('[data-order-note]')!.childElementCount).toBe(0);
    expect(document.querySelector('[data-order-note]')!.className).toContain('empty:hidden');
  });

  it('the column\'s parts stand 6px apart, not 8 (2, not 6, on a phone)', () => {
    short(true);
    render(<Page wide />);
    expect(document.querySelector('[data-order-side]')!.className).toMatch(/(^| )gap-1\.5( |$)/);
    cleanup();
    room = { w: 1000, h: NOTES_ROOM.wide };
    render(<Page wide />);
    expect(document.querySelector('[data-order-side]')!.className).toMatch(/(^| )gap-2( |$)/);
    cleanup();
    short(false);
    render(<Page wide={false} tab="pay" />);
    // golden 23 on 6f6fa5a7: the whole order on a 360x640 phone's «الدفع» was 5px over in its one line
    expect(document.querySelector('[data-order-side]')!.className).toContain('max-[899px]:gap-0.5');
    expect(document.querySelector('[data-order-side]')!.className).not.toMatch(/max-\[899px\]:gap-1/);
  });

  it('on a phone the tabs, the delivery\'s line and «حفظ الطلب» are 44px, not 48', () => {
    short(false);
    render(<Page wide={false} tab="pay" when={<TopLineField label="when"><span /></TopLineField>} />);
    expect(document.querySelector('[data-tab]')!.className).toContain('h-11');
    expect(document.querySelector('[data-order-save]')!.className).toContain('min-h-11');
    expect(document.querySelector('[data-order-when] > div')!.className).toContain('h-11');
    cleanup();
    room = { w: 390, h: NOTES_ROOM.narrow };
    render(<Page wide={false} tab="pay" when={<TopLineField label="when"><span /></TopLineField>} />);
    expect(document.querySelector('[data-tab]')!.className).toContain('h-12');
    expect(document.querySelector('[data-order-save]')!.className).toContain('min-h-12');
    expect(document.querySelector('[data-order-when] > div')!.className).toContain('h-[48px]');
  });
});
