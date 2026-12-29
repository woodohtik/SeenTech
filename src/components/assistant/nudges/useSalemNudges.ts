import { useCallback, useEffect, useRef } from 'react';
import { getAuthHeader } from '../useAssistantStatus';
import { isFormPage } from '../../../lib/formPages';
import type { ChatMessage } from '../types';
import { resetNudgeBadge, setNudgeBadge } from './nudgeStore';

/**
 * Salem writes first (seen-salem-employee-task.md, phase 4). The server decides what is new and keeps each
 * message once per employee (salemNudgeRun.ts); this asks it when the system opens, every two hours while the
 * page is in front, and at once on coming back to the tab after two hours or more (founder question 6: only
 * while the system is open). What comes back goes into the chat as Salem's own message, one bubble each, so
 * «أي طلب؟» after it has its context. The chat never opens by itself (question 1): his picture shows the count
 * and the first message for 7 seconds -- not while an order is being made, paid or measured (question 2).
 */
export const NUDGE_EVERY_MS = 2 * 3_600_000;
export const PREVIEW_MS = 7_000;

export interface SentNudge { id: string; kind: string; body: string; at: string }

/** Making an order (its measurements are in it) or a customer's measurements, or taking payment at the counter. */
export function isBusyPage(pathname: string): boolean {
  return isFormPage(pathname) || pathname === '/sales' || pathname.startsWith('/sales/');
}

export async function fetchNudges(): Promise<SentNudge[]> {
  const headers = await getAuthHeader();
  if (!headers.Authorization) return [];
  const res = await fetch('/api/assistant/nudges', { headers });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data?.nudges) ? data.nudges : [];
}

export async function markNudges(ids: string[], clicked = false): Promise<void> {
  if (!ids.length) return;
  const headers = { ...(await getAuthHeader()), 'Content-Type': 'application/json' };
  await fetch('/api/assistant/nudges/read', { method: 'POST', headers, body: JSON.stringify({ ids: ids.slice(0, 20), clicked }) }).catch(() => undefined);
}

/** One check's messages as one Salem message: the chat shows each paragraph as its own bubble. */
export function nudgeMessage(list: SentNudge[], now = Date.now()): ChatMessage {
  return { role: 'assistant', content: list.map((n) => n.body).join('\n\n'), at: now, nudges: list.map((n) => n.id) };
}

export const isNudge = (m: ChatMessage) => Array.isArray(m.nudges) && m.nudges.length > 0;

/**
 * Opening the last conversation (useResumeConversation) replaces what the tab shows; Salem's messages that came
 * before it are kept, after it.
 */
export function keepingNudges(
  openConversation: (id: string) => Promise<void>, current: () => ChatMessage[], addLocal: (m: ChatMessage[]) => void,
) {
  return async (id: string) => {
    const kept = current().filter(isNudge);
    await openConversation(id);
    if (kept.length) addLocal(kept);
  };
}

export function useSalemNudges({ on, open, pathname, addLocal, onOpen }: {
  /** The assistant is on and turned on by the owner (the server checks the rest). */
  on: boolean;
  /** The chat is open: what arrives is seen at once. */
  open: boolean;
  pathname: string;
  addLocal: (messages: ChatMessage[]) => void;
  /** Opens the chat (the preview was pressed). */
  onOpen: () => void;
}): void {
  const unread = useRef<string[]>([]);
  const last = useRef(0);
  const live = useRef({ open, pathname, addLocal, onOpen });
  live.current = { open, pathname, addLocal, onOpen };

  const openFromPreview = useCallback(() => {
    void markNudges(unread.current, true);
    unread.current = [];
    resetNudgeBadge();
    live.current.onOpen();
  }, []);

  const check = useCallback(async () => {
    last.current = Date.now();
    const list = await fetchNudges().catch(() => [] as SentNudge[]);
    if (!list.length) return;
    live.current.addLocal([nudgeMessage(list)]);
    if (live.current.open) { void markNudges(list.map((n) => n.id)); return; }
    unread.current = [...unread.current, ...list.map((n) => n.id)];
    const quiet = isBusyPage(live.current.pathname);
    setNudgeBadge({ count: unread.current.length, openFromPreview, ...(quiet ? {} : { preview: list[0].body }) });
    // The preview goes after 7 seconds; the count stays until the chat is opened.
    if (!quiet) window.setTimeout(() => setNudgeBadge({ preview: null }), PREVIEW_MS);
  }, [openFromPreview]);

  useEffect(() => {
    if (!on) return undefined;
    void check();
    const every = window.setInterval(() => { if (document.visibilityState === 'visible') void check(); }, NUDGE_EVERY_MS);
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - last.current >= NUDGE_EVERY_MS) void check(); };
    document.addEventListener('visibilitychange', back);
    return () => { window.clearInterval(every); document.removeEventListener('visibilitychange', back); resetNudgeBadge(); };
  }, [on, check]);

  // Opened: all seen.
  useEffect(() => {
    if (!open || !unread.current.length) return;
    void markNudges(unread.current);
    unread.current = [];
    resetNudgeBadge();
  }, [open]);
}
