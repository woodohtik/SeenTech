// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' }, t: (k: string, o?: Record<string, unknown>) => (o?.meters !== undefined ? `${k}:${o.meters}` : k) }) }));
let room = { w: 1000, h: 900 };
vi.mock('../../../lib/useElementSize', () => ({ useElementSize: () => room }));

import { OrderInlinePage, OrderInlineNote, NOTES_ROOM, useOrderFit } from './OrderInlinePage';

afterEach(() => { cleanup(); room = { w: 1000, h: 900 }; });

function CardFabric() {
  const { compact, meters } = useOrderFit();
  return <p data-testid="card">{compact && typeof meters === 'number' ? `fabric:${meters.toFixed(2)}` : 'card'}</p>;
}

function Page({ wide, tab = 'pieces', meters }: { wide: boolean; tab?: 'pieces' | 'pay'; meters?: number | null }) {
  return (
    <OrderInlinePage wide={wide} tab={tab} onTab={() => {}} formId="f" saving={false} saveLabel="save" total={10} count={1}
      tabs={[{ key: 'pieces', name: 'pieces' }, { key: 'pay', name: 'pay' }]}
      area={<div data-testid="area" />} pieces={<div data-testid="pieces" />} card={<CardFabric />} when={<div data-testid="when" />}
      money={<div data-order-money="" />} extras={<div data-testid="extras" />} meters={meters}
      notes={(compact) => <section data-order-notes-panel={compact ? 'compact' : 'tall'} />}
      note={<OrderInlineNote missing={false} meters={meters} />} />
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
