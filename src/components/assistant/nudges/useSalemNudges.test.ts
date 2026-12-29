// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../useAssistantStatus', () => ({ getAuthHeader: async () => ({ Authorization: 'Bearer t' }) }));

import { isBusyPage, keepingNudges, nudgeMessage, NUDGE_EVERY_MS, PREVIEW_MS, useSalemNudges } from './useSalemNudges';
import { resetNudgeBadge, useNudgeBadge } from './nudgeStore';
import type { ChatMessage } from '../types';

// seen-salem-employee-task.md, phase 4: asked when the system opens, every two hours while the page is in front,
// and on coming back after two hours; the chat never opens by itself -- the count and a 7-second preview, but no
// preview while an order is made, paid or measured; opened, all seen.
const welcome = [
  { id: 'a1', kind: 'welcome', body: 'صباح الخير يا فهد', at: '' },
  { id: 'a2', kind: 'dueToday', body: '[طلب 1045](/orders?q=1045) موعده اليوم', at: '' },
];
let replies: unknown[][] = [];
const calls: { url: string; body?: unknown }[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  replies = [];
  calls.length = 0;
  resetNudgeBadge();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith('/read')) return new Response(null, { status: 204 });
    return new Response(JSON.stringify({ nudges: replies.shift() ?? [] }), { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
function mount(props: Partial<Parameters<typeof useSalemNudges>[0]> = {}) {
  const added: ChatMessage[][] = [];
  const onOpen = vi.fn();
  const view = renderHook((p: Parameters<typeof useSalemNudges>[0]) => { useSalemNudges(p); return useNudgeBadge(); }, {
    initialProps: { on: true, open: false, pathname: '/', addLocal: (m: ChatMessage[]) => added.push(m), onOpen, ...props },
  });
  return { ...view, added, onOpen };
}
const checks = () => calls.filter((c) => c.url === '/api/assistant/nudges').length;

describe('useSalemNudges', () => {
  it('on opening: one Salem message with a bubble each, the count and the preview; the preview goes after 7 seconds', async () => {
    replies = [welcome];
    const { result, added } = mount();
    await flush();
    expect(added).toHaveLength(1);
    expect(added[0][0]).toMatchObject({ role: 'assistant', nudges: ['a1', 'a2'] });
    expect(added[0][0].content).toBe('صباح الخير يا فهد\n\n[طلب 1045](/orders?q=1045) موعده اليوم');
    expect(result.current.count).toBe(2);
    expect(result.current.preview).toBe('صباح الخير يا فهد');
    await act(async () => { await vi.advanceTimersByTimeAsync(PREVIEW_MS); });
    expect(result.current.preview).toBeNull();
    expect(result.current.count).toBe(2);
  });

  it('every two hours while in front; not while hidden, then at once on coming back', async () => {
    mount();
    await flush();
    expect(checks()).toBe(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(NUDGE_EVERY_MS); });
    expect(checks()).toBe(2);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(NUDGE_EVERY_MS); });
    expect(checks()).toBe(2);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0); });
    expect(checks()).toBe(3);
    // Back again a minute later: not again.
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0); });
    expect(checks()).toBe(3);
  });

  it('while an order is being made: the count, no preview', async () => {
    replies = [welcome];
    const { result } = mount({ pathname: '/orders/new' });
    await flush();
    expect(result.current.count).toBe(2);
    expect(result.current.preview).toBeNull();
  });

  it('opening the chat: all seen, the count gone', async () => {
    replies = [welcome];
    const { result, rerender, onOpen } = mount();
    await flush();
    rerender({ on: true, open: true, pathname: '/', addLocal: () => undefined, onOpen });
    await flush();
    expect(result.current.count).toBe(0);
    expect(calls.find((c) => c.url.endsWith('/read'))?.body).toEqual({ ids: ['a1', 'a2'], clicked: false });
  });

  it('pressing the preview: opens the chat and counts it as clicked', async () => {
    replies = [welcome];
    const { result, onOpen } = mount();
    await flush();
    await act(async () => { result.current.openFromPreview!(); await vi.advanceTimersByTimeAsync(0); });
    expect(onOpen).toHaveBeenCalled();
    expect(calls.find((c) => c.url.endsWith('/read'))?.body).toEqual({ ids: ['a1', 'a2'], clicked: true });
  });

  it('switched off: never asks', async () => {
    mount({ on: false });
    await flush();
    expect(checks()).toBe(0);
  });
});

describe('the helpers', () => {
  it('the busy pages: the new order, a customer\'s measurements, the counter', () => {
    expect(isBusyPage('/orders/new')).toBe(true);
    expect(isBusyPage('/customers/new')).toBe(true);
    expect(isBusyPage('/sales')).toBe(true);
    expect(isBusyPage('/orders')).toBe(false);
    expect(isBusyPage('/')).toBe(false);
  });

  it('opening the last conversation keeps Salem\'s messages, after it', async () => {
    const nudge = nudgeMessage(welcome, 1);
    let shown: ChatMessage[] = [nudge];
    const open = async () => { shown = [{ role: 'user', content: 'كم دخلنا أمس' }]; };
    await keepingNudges(open, () => shown, (m) => { shown = [...shown, ...m]; })('c1');
    expect(shown.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(shown[1].nudges).toEqual(['a1', 'a2']);
  });
});
