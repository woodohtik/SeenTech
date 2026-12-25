import { describe, expect, it } from 'vitest';
import { requestContent, withOutcome } from './outcomes';
import type { ChatMessage } from '../types';

// seen-salem-actions-inventory-task.md, phase 3: after «احفظ» or «إلغاء» the card's outcome stays on its
// message, and Salem reads it (unseen in the chat) with the next question.
const messages: ChatMessage[] = [
  { role: 'user', content: 'ضيف قماش' },
  { role: 'assistant', id: 'r1', content: 'جهزته لك، راجعه واضغط احفظ', toolResults: [{ name: 'draftInventoryItem', result: { ready: true }, live: true }] },
];

describe('card outcomes', () => {
  it('kept on the tool result of that reply only', () => {
    const next = withOutcome(messages, 'r1', 0, { status: 'saved', note: 'انحفظ: ياباني' });
    expect(next[1].toolResults![0].outcome).toEqual({ status: 'saved', note: 'انحفظ: ياباني' });
    expect(next[0]).toBe(messages[0]);
    expect(messages[1].toolResults![0].outcome).toBeUndefined();
  });

  it('Salem reads the outcome with the reply, the chat never shows it', () => {
    const next = withOutcome(messages, 'r1', 0, { status: 'cancelled', note: 'ألغى الموظف المسودة: ياباني' });
    expect(requestContent(next[1])).toBe('جهزته لك، راجعه واضغط احفظ\n[ألغى الموظف المسودة: ياباني]');
    expect(next[1].content).toBe('جهزته لك، راجعه واضغط احفظ');
    expect(requestContent(messages[0])).toBe('ضيف قماش');
  });
});
