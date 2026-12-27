// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

// seen-assistant-speed-task.md, phase 5 item 2: while a reply streams, the
// replies before it are not drawn again.
const cardRenders = vi.hoisted(() => [] as string[]);
vi.mock('./chat/ToolMessage', () => ({
  ToolMessage: ({ name }: { name: string }) => { cardRenders.push(name); return <div>{name}</div>; },
}));
vi.mock('./chat/PageButtons', () => ({ PageButtons: () => null, pageRoutes: () => [] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { MessageList } from './MessageList';

afterEach(cleanup);
Element.prototype.scrollIntoView = vi.fn(); // not in jsdom

const stable = {
  isSending: true, progress: null, notice: null, access: { isAdmin: true, can: () => true },
  onAsk: () => {}, onRetry: () => {}, onNavigate: () => {}, onStartTour: () => {},
  onRate: async () => true, onCloseRating: () => {},
};

describe('the message list while a reply streams', () => {
  it('draws only the reply being written', () => {
    const done = { role: 'assistant' as const, id: 'r1', content: 'تم', toolResults: [{ name: 'getSalesSummary', result: {} }], at: 1 };
    const question = { role: 'user' as const, content: 'وش الطلبات؟' };
    const writing = (text: string) => ({ role: 'assistant' as const, id: 'r2', content: text, toolResults: [{ name: 'getPendingOrders', result: {} }] });

    const { rerender } = render(<MessageList {...stable} messages={[done, question, writing('أ')]} />);
    cardRenders.length = 0;
    rerender(<MessageList {...stable} messages={[done, question, writing('أب')]} />);
    expect(cardRenders).toEqual(['getPendingOrders']);
  });
});
