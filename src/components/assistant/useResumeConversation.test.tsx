// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { useResumeConversation } from './useResumeConversation';

afterEach(cleanup);

// seen-salem-employee-task.md, phase 2 (founder question 8): one conversation that goes on, like with a
// person. Opening the chat in a new tab carries on with your last conversation, not an empty one.
const summary = (id: string) => ({ id, title: 'سالم', updatedAt: '2026-12-29T08:00:00Z' });

describe('useResumeConversation', () => {
  it('opened with nothing in this tab: the newest conversation comes back', async () => {
    const list = vi.fn(async () => [summary('newest'), summary('older')]);
    const open = vi.fn(async () => {});
    renderHook(() => useResumeConversation({ open: true, empty: true, list, openConversation: open }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('newest'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('this tab already has the conversation: nothing is fetched', () => {
    const list = vi.fn(async () => [summary('newest')]);
    renderHook(() => useResumeConversation({ open: true, empty: false, list, openConversation: vi.fn() }));
    expect(list).not.toHaveBeenCalled();
  });

  it('closed: nothing is fetched until the chat opens, and only once', async () => {
    const list = vi.fn(async () => [summary('newest')]);
    const open = vi.fn(async () => {});
    const { rerender } = renderHook((p: { open: boolean }) => useResumeConversation({ open: p.open, empty: true, list, openConversation: open }), { initialProps: { open: false } });
    expect(list).not.toHaveBeenCalled();
    rerender({ open: true });
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    rerender({ open: false });
    rerender({ open: true });
    await new Promise((r) => setTimeout(r, 10));
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('no conversation yet, or the list fails: the empty chat stays', async () => {
    const open = vi.fn(async () => {});
    renderHook(() => useResumeConversation({ open: true, empty: true, list: async () => [], openConversation: open }));
    renderHook(() => useResumeConversation({ open: true, empty: true, list: async () => { throw new Error('x'); }, openConversation: open }));
    await new Promise((r) => setTimeout(r, 10));
    expect(open).not.toHaveBeenCalled();
  });

  it('a question typed while the list loads: the old conversation does not replace it', async () => {
    let release: (v: ReturnType<typeof summary>[]) => void = () => {};
    const list = vi.fn(() => new Promise<ReturnType<typeof summary>[]>((r) => { release = r; }));
    const open = vi.fn(async () => {});
    const { rerender } = renderHook((p: { empty: boolean }) => useResumeConversation({ open: true, empty: p.empty, list, openConversation: open }), { initialProps: { empty: true } });
    rerender({ empty: false });
    release([summary('newest')]);
    await new Promise((r) => setTimeout(r, 10));
    expect(open).not.toHaveBeenCalled();
  });
});
