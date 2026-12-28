import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CardOutcome, ChatMessage, ChatNotice, ChatProgress, ConversationSummary, ToolResult } from './types';
import { refusalNotice } from './chatRefusal';
import { getAuthHeader } from './useAssistantStatus';
import { newReplyId, newConversationId, chatStorageKey } from './chatIds';
import { startTurnMarks } from './turnMarks';
import { createFrameBatch } from './frameBatch';
import { requestContent, withOutcome } from './inventory/outcomes';
import { useCardFlow } from './inventory/useCardFlow';

// seen-ai-assistant-zatca-cr-task.md #1: a request never waits forever (a provider that hangs).
const REQUEST_TIMEOUT_MS = 40_000;

// #3: only the last 20 messages go with each request (the cost); the chat on screen keeps them all.
const MAX_HISTORY_MESSAGES = 20;

export { newReplyId, newConversationId } from './chatIds';

export type { ConversationSummary } from './types';

/** Below this many messages left, the box says how many remain. */
export const REMAINING_WARNING_AT = 5;

interface UseAssistantChatOptions {
  storageScope?: string | null;
  userName?: string;
  userRole?: string;
  /** The page key (catalog.pageKeyForPath) sent so the model knows where the person is. */
  page?: string;
  /** A reply finished and asked for a guided tour to start (the user agreed in words). */
  onTourRequested: (topic: string) => void;
}

/**
 * The conversation with /api/chat: sending, the NDJSON stream, cancel, retry,
 * and keeping the conversation across a page refresh. No markup lives here.
 *
 * Unchanged from the previous assistant: the 40s timeout, the 20-message
 * window, cancel and retry on one AbortController, sessionStorage, and what
 * 403 / 429 / 503 mean.
 */
export function useAssistantChat({ storageScope, userName, userRole, page, onTourRequested }: UseAssistantChatOptions) {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [progress, setProgress] = useState<ChatProgress | null>(null);
  const [notice, setNotice] = useState<ChatNotice | null>(null);
  /** The text of the reply that just finished, for the screen reader. Set once per reply. */
  const [announcement, setAnnouncement] = useState('');
  /** The id the server keeps this conversation under (2-4). A new one per new conversation. */
  const [conversationId, setConversationId] = useState<string>(newConversationId);
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;

  const abortControllerRef = useRef<AbortController | null>(null);
  const manualCancelRef = useRef(false);
  const lastRequestMessagesRef = useRef<ChatMessage[] | null>(null);
  const hydratedScopeRef = useRef<string | null>(null);
  const pendingTourTopicRef = useRef<string | null>(null);

  // #2: استرجاع المحادثة من sessionStorage عند توفر storageScope -- مرة واحدة
  // فقط لكل تبويب/جلسة متصفح، لا localStorage (لا داعٍ لبقاء المحادثة بعد
  // إغلاق المتصفح، وsessionStorage يعزل تلقائياً بين تبويبات/مستخدمين
  // مختلفين على نفس الجهاز بلا أي منطق إضافي).
  useEffect(() => {
    if (!storageScope || hydratedScopeRef.current === storageScope) return;
    hydratedScopeRef.current = storageScope;
    try {
      const raw = sessionStorage.getItem(chatStorageKey(storageScope));
      if (raw) {
        const parsed = JSON.parse(raw);
        // Before 2-4 only the messages were kept, as a bare array.
        if (Array.isArray(parsed) && parsed.length > 0) setMessages(parsed.filter((m: ChatMessage) => !m.local?.pending));
        else if (parsed && Array.isArray(parsed.messages)) {
          setMessages(parsed.messages.filter((m: ChatMessage) => !m.local?.pending)); // a save left at «يكتب…» by a reload
          if (typeof parsed.conversationId === 'string') setConversationId(parsed.conversationId);
        }
      }
    } catch {
      // تخزين تالف أو غير متاح (وضع التصفح الخاص) -- يبدأ بمحادثة فارغة فقط
    }
  }, [storageScope]);

  useEffect(() => {
    if (!storageScope) return;
    try {
      if (messages.length === 0) sessionStorage.removeItem(chatStorageKey(storageScope));
      else sessionStorage.setItem(chatStorageKey(storageScope), JSON.stringify({ conversationId, messages }));
    } catch {
      // مساحة التخزين ممتلئة أو غير متاحة -- المحادثة ببساطة لن تنجو من تحديث الصفحة
    }
  }, [messages, storageScope, conversationId]);

  // استُخرجت من sendMessage لتُستدعى أيضاً من زر "إعادة المحاولة" (#7) بنفس
  // requestMessages الفاشلة تماماً دون إضافة رسالة مستخدم مكررة.
  const performRequest = useCallback(async (requestMessages: ChatMessage[]) => {
    const marks = startTurnMarks(); // seen-assistant-speed-task.md, phase 0
    setIsSending(true);
    setProgress({ tool: null });
    setNotice(null);
    manualCancelRef.current = false;

    // #1: مهلة زمنية قصوى + إمكانية إلغاء يدوي (cancel أدناه) عبر نفس
    // AbortController -- كلاهما يصل لنفس catch، يُفرَّقان عبر manualCancelRef.
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let startedReply = false;
    let textAcc = '';
    let afterTool = false;
    const toolResultsAcc: ToolResult[] = [];
    const toolErrorsAcc: string[] = [];

    // The last message is the reply being written; replace it with the latest snapshot.
    const replyId = newReplyId();
    const writeReply = (extra: Partial<ChatMessage> = {}) => {
      const snapshot: ChatMessage = {
        role: 'assistant',
        id: replyId,
        content: textAcc,
        toolResults: [...toolResultsAcc],
        ...(toolErrorsAcc.length ? { toolErrors: [...toolErrorsAcc] } : {}),
        ...extra,
      };
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = snapshot;
        return copy;
      });
    };
    const frame = createFrameBatch(() => writeReply()); // phase 5: one screen update per frame

    try {
      const authHeader = await getAuthHeader();
      if (!authHeader.Authorization) throw new Error('no_session');

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          // Only what the server reads; the local-only fields stay here.
          messages: requestMessages.filter((m) => !m.local?.pending && !m.aside).slice(-MAX_HISTORY_MESSAGES).map((m) => ({ role: m.role, content: requestContent(m), toolResults: m.toolResults })),
          userName,
          userRole,
          page,
          conversationId: conversationIdRef.current, replyId,
          quote: requestMessages[requestMessages.length - 1]?.quote, // round 2, item 3
        }),
        signal: controller.signal,
      });

      const refusal = await refusalNotice(res, t);
      if (refusal) { setNotice(refusal); return; }
      if (!res.ok || !res.body) throw new Error('request_failed');

      setMessages((prev) => [...prev, { role: 'assistant', id: replyId, content: '', toolResults: [] }]);
      startedReply = true;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let lineBuffer = '';
      let serverTimings: unknown;
      pendingTourTopicRef.current = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        lineBuffer += decoder.decode(value, { stream: true });
        const lines = lineBuffer.split('\n');
        lineBuffer = lines.pop() || ''; // آخر سطر قد يكون غير مكتمل بعد
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const part = JSON.parse(line);
            if (part.t === 'text') {
              marks.firstText();
              // The words themselves now show the work; the progress line goes.
              setProgress(null);
              // Text written after a tool call is a new paragraph, not a
              // continuation of the sentence before the call.
              if (afterTool && textAcc && !/\s$/.test(textAcc) && !/^\s/.test(part.v)) textAcc += '\n\n';
              afterTool = false;
              textAcc += part.v;
            } else if (part.t === 'status') {
              // «thinking»: the server accepted the question (phase 2); no tool yet.
              setProgress({ tool: typeof part.name === 'string' && part.name !== 'thinking' ? part.name : null });
            } else if (part.t === 'error') {
              // every provider failed after the stream began: an empty reply, shown as error below
            } else if (part.t === 'tool') {
              marks.firstCard();
              afterTool = true;
              toolResultsAcc.push({ name: part.name, result: part.result, live: true });
              if (part.name === 'guidedTour' && part.result?.action === 'start' && part.result?.topic) {
                pendingTourTopicRef.current = part.result.topic;
              }
            } else if (part.t === 'tool-error') {
              afterTool = true;
              toolErrorsAcc.push(typeof part.name === 'string' ? part.name : '');
            } else if (part.t === 'timings') {
              serverTimings = part.v;
            }
          } catch {
            // سطر NDJSON غير صالح (نادر) — تجاهله بدل كسر المحادثة كاملة
          }
        }
        frame.request();
      }
      frame.cancel();

      // An error line, or a reply that ended with nothing in it: error and retry.
      if (!textAcc && !toolResultsAcc.length && !toolErrorsAcc.length) throw new Error('request_failed');
      writeReply({ at: Date.now() });
      marks.done(serverTimings);
      setAnnouncement(textAcc);
      try {
        navigator.vibrate?.(40);
      } catch {
        // اهتزاز غير مدعوم (سطح المكتب غالباً) -- تجاهل
      }

      // المستخدم وافق نصياً على جولة تعليمية عُرضت سابقاً — بعد اكتمال رد
      // المساعد كاملاً (النص الختامي مرئي أولاً)، ابدأ الجولة على الموضوع المطلوب.
      if (pendingTourTopicRef.current) {
        const topic = pendingTourTopicRef.current;
        pendingTourTopicRef.current = null;
        window.setTimeout(() => onTourRequested(topic), 500);
      }
    } catch (err: any) {
      // What already arrived is kept and marked finished, so it can be read and copied.
      frame.cancel();
      if (startedReply && (textAcc || toolResultsAcc.length)) writeReply({ at: Date.now() });
      else if (startedReply) setMessages((prev) => prev.slice(0, -1));

      if (err?.name === 'AbortError') {
        if (manualCancelRef.current) {
          setNotice({ kind: 'cancelled', message: t('ai.request_cancelled'), canRetry: false });
        } else {
          lastRequestMessagesRef.current = requestMessages;
          setNotice({ kind: 'timeout', message: t('ai.request_timeout'), canRetry: true });
        }
      } else {
        console.error('SeenAI chat error:', err);
        lastRequestMessagesRef.current = requestMessages;
        setNotice({ kind: 'error', message: t('ai.error_generic'), canRetry: true });
      }
    } finally {
      window.clearTimeout(timeoutId);
      abortControllerRef.current = null;
      setIsSending(false);
      setProgress(null);
    }
  }, [userName, userRole, page, t, onTourRequested]);

  /** Sends a new question. Returns false when there is nothing to send or a reply is still coming. */
  const sendMessage = useCallback((text: string, extra?: Pick<ChatMessage, 'attachment' | 'quote'>): boolean => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return false;
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed, at: Date.now(), ...extra }];
    setMessages(nextMessages);
    void performRequest(nextMessages);
    return true;
  }, [isSending, messages, performRequest]);

  // #1: إيقاف يدوي -- يستخدم نفس AbortController الخاص بالمهلة الزمنية.
  const cancel = useCallback(() => {
    manualCancelRef.current = true;
    abortControllerRef.current?.abort();
  }, []);

  // #7: إعادة محاولة بنفس requestMessages الفاشلة تماماً -- لا عبر sendMessage
  // (التي كانت ستُلحق رسالة مستخدم مكررة فوق الرسالة الفاشلة الموجودة أصلاً).
  // الرد الناقص من المحاولة الفاشلة يُزال أولاً حتى لا يبقى مع الرد الجديد.
  const retry = useCallback(() => {
    const request = lastRequestMessagesRef.current;
    if (!request) return;
    setMessages(request);
    void performRequest(request);
  }, [performRequest]);

  const startNewConversation = useCallback(() => {
    setConversationId(newConversationId());
    setMessages([]);
    setNotice(null);
    setAnnouncement('');
    lastRequestMessagesRef.current = null;
  }, []);

  /**
   * Rates a finished reply (2-1). The mark shows at once; if the request
   * fails it is taken back, so the person can try again.
   */
  const rate = useCallback(async (messageId: string, rating: 'up' | 'down', comment?: string | null) => {
    const index = messages.findIndex((m) => m.id === messageId);
    if (index < 0) return false;
    const reply = messages[index];
    const question = [...messages.slice(0, index)].reverse().find((m) => m.role === 'user')?.content ?? null;
    const before = { rating: reply.rating, ratingClosed: reply.ratingClosed };
    const patchReply = (fields: Partial<ChatMessage>) =>
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, ...fields } : m)));

    patchReply({ rating, ratingClosed: rating === 'up' || comment !== undefined });
    try {
      const authHeader = await getAuthHeader();
      const res = await fetch('/api/assistant-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          messageKey: messageId,
          rating,
          comment: comment ?? null,
          question,
          toolNames: (reply.toolResults || []).map((r) => r.name),
          page,
        }),
      });
      if (!res.ok) throw new Error(`feedback ${res.status}`);
      return true;
    } catch (err) {
      console.error('SeenAI feedback error:', err);
      patchReply(before);
      return false;
    }
  }, [messages, page]);
  const recordOutcome = useCallback((id: string, i: number, o: CardOutcome) => setMessages((prev) => withOutcome(prev, id, i, o)), []); // a draft saved or cancelled
  // seen-salem-chat-buttons-task.md, phase 3: a press on a draft's button is a message, «انضاف» once the save worked.
  const cardFlow = useCardFlow(setMessages, recordOutcome, t('ai.inventory.reply_failed'));
  /** Closes the "what went wrong?" box without a comment. */
  const closeRating = useCallback((messageId: string) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, ratingClosed: true } : m)));
  }, []);

  /** This person's past conversations (last 30 days), newest first. Throws on failure. */
  const listConversations = useCallback(async (): Promise<ConversationSummary[]> => {
    const res = await fetch('/api/assistant/conversations', { headers: await getAuthHeader() });
    if (!res.ok) throw new Error(`history ${res.status}`);
    return (await res.json()).conversations || [];
  }, []);

  /** Opens a past conversation in place of the current one. Throws on failure. */
  const openConversation = useCallback(async (id: string) => {
    const res = await fetch(`/api/assistant/conversations/${encodeURIComponent(id)}`, { headers: await getAuthHeader() });
    if (!res.ok) throw new Error(`history ${res.status}`);
    const data = await res.json();
    if (abortControllerRef.current) {
      manualCancelRef.current = true;
      abortControllerRef.current.abort();
    }
    setConversationId(data.id);
    setMessages(Array.isArray(data.messages) ? data.messages : []);
    setNotice(null);
    setAnnouncement('');
    lastRequestMessagesRef.current = null;
  }, []);

  /** Deletes a past conversation; if it is the open one, a new one starts. Throws on failure. */
  const deleteConversation = useCallback(async (id: string) => {
    const res = await fetch(`/api/assistant/conversations/${encodeURIComponent(id)}`, { method: 'DELETE', headers: await getAuthHeader() });
    if (!res.ok && res.status !== 404) throw new Error(`history ${res.status}`);
    if (id === conversationIdRef.current) startNewConversation();
  }, [startNewConversation]);

  return {
    messages, isSending, progress, notice, announcement, sendMessage, cancel, retry, startNewConversation, rate, closeRating,
    conversationId, listConversations, openConversation, deleteConversation, recordOutcome, cardFlow,
  };
}
