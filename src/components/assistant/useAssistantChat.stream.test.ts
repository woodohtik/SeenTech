// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

vi.mock('./useAssistantStatus', () => ({ getAuthHeader: async () => ({ Authorization: 'Bearer test' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { useAssistantChat } from './useAssistantChat';

// seen-assistant-speed-task.md, phase 2: the server now answers at once with
// a «thinking» line, and when every provider fails after that it says so in
// the stream ({"t":"error"}) instead of a 502.

function streamOf(lines: object[]): Response {
  const body = new ReadableStream({
    start(controller) {
      for (const l of lines) controller.enqueue(new TextEncoder().encode(JSON.stringify(l) + '\n'));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
}

describe('useAssistantChat and the stream', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('a «thinking» line is not a tool, and the reply that follows is shown', async () => {
    const seen: Array<string | null> = [];
    vi.stubGlobal('fetch', vi.fn(async () => streamOf([{ t: 'status', name: 'thinking' }, { t: 'text', v: 'مرحبا' }])));
    const { result } = renderHook(() => {
      const chat = useAssistantChat({ storageScope: 't1', onTourRequested: () => {} });
      if (chat.progress) seen.push(chat.progress.tool);
      return chat;
    });
    act(() => { result.current.sendMessage('سؤال'); });
    await waitFor(() => expect(result.current.isSending).toBe(false));
    expect(result.current.messages.at(-1)).toMatchObject({ role: 'assistant', content: 'مرحبا' });
    expect(result.current.notice).toBeNull();
    expect(seen).not.toContain('thinking');
  });

  it('an error line with nothing before it shows the error with retry, like a 502', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => streamOf([{ t: 'status', name: 'thinking' }, { t: 'error' }])));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useAssistantChat({ storageScope: 't1', onTourRequested: () => {} }));
    act(() => { result.current.sendMessage('سؤال'); });
    await waitFor(() => expect(result.current.isSending).toBe(false));
    expect(result.current.notice).toMatchObject({ kind: 'error', canRetry: true });
    expect(result.current.messages.map((m) => m.role)).toEqual(['user']);
  });

  // Seen on staging (13 Dec): a reply that ended with nothing at all -- no
  // words, no card, no error line -- showed as an empty answer.
  it('a reply that ends with nothing in it shows the error with retry, not an empty answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => streamOf([{ t: 'status', name: 'thinking' }])));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useAssistantChat({ storageScope: 't1', onTourRequested: () => {} }));
    act(() => { result.current.sendMessage('سؤال'); });
    await waitFor(() => expect(result.current.isSending).toBe(false));
    expect(result.current.notice).toMatchObject({ kind: 'error', canRetry: true });
    expect(result.current.messages.map((m) => m.role)).toEqual(['user']);
  });
});
