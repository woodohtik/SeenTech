/**
 * Saving Salem's draft by words (seen-salem-employee-task.md, phase 3; before it the draft's buttons of
 * seen-salem-chat-buttons-task.md). The newest draft is offered here; after Salem's «أحفظه؟» one word from the
 * list (approval.ts) is the yes. In order:
 *   1. your word as your bubble, and Salem «يكتب…»;
 *   2. the save runs -- the add screen's own createInventoryItem / writeProductImportRows, in this page with the
 *      employee's session (the runner, ActionButtons.tsx); Salem never saves;
 *   3. only then Salem's answer replaces «يكتب…»: «حفظته لك.» after a save that worked, «ما انحفظ…» after one
 *      that did not (and the next yes tries again).
 * One save at a time and none after it worked: a second yes while the first runs does nothing -- one item. A
 * draft older than 30 minutes, or from an earlier visit, is gone: Salem says so and nothing is saved. These
 * messages send no request and use no message of the day.
 */
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { CardOutcome, CardRef, ChatMessage } from '../types';
import { isApproval } from './approval';

export interface CardRunResult {
  reply: string;
  outcome?: CardOutcome;
  /** It failed: the next yes tries again. */
  retry?: boolean;
}
export type CardRunner = () => Promise<CardRunResult>;

/** The draft that waits for a yes: the newest, not saved, nothing said after its question. */
export interface DraftOffer {
  card: CardRef;
  save: CardRunner;
  /** When Salem asked (the draft, or his answer to a save that failed). */
  at: number;
  /** Made in this visit; one reopened from history is gone. */
  live: boolean;
  /** Salem's words when it went: «راحت عني…». */
  gone: string;
}

/** Past this, «ايه» no longer saves (task, phase 3, item 4). */
export const DRAFT_TTL_MS = 30 * 60_000;

export interface CardFlow {
  /** The draft whose save is running, if any. */
  busy: string | null;
  run: (card: CardRef, label: string, runner: CardRunner) => Promise<boolean>;
  /** The newest draft offers its save (null: none waits). */
  offer: (draft: DraftOffer | null) => void;
  /** Your text, if it is a yes and a draft waits: saved (or Salem says it went), and true. */
  typed: (text: string) => boolean;
  /** A draft waits for a yes now (seen-salem-employee-task.md, phase 2: a photo goes with it). */
  hasDraft: () => boolean;
  /** Messages that send no request and use no message of the day (a photo, and Salem's ready line about it). */
  addLocal: (messages: ChatMessage[]) => void;
}

export const cardKey = (card: CardRef) => `${card.messageId}:${card.toolIndex}`;

type SetMessages = (update: (prev: ChatMessage[]) => ChatMessage[]) => void;
type RecordOutcome = (messageId: string, toolIndex: number, outcome: CardOutcome) => void;

/** A yes this soon after a save, with nothing new waiting, is the same tap twice: let go, not words to Salem. */
export const SAVED_ECHO_MS = 3_000;

const fresh = (d: DraftOffer | null): boolean => Boolean(d && d.live && Date.now() - d.at <= DRAFT_TTL_MS);

/** `failed`: Salem's words for a save that failed without its own (a runner that threw). */
export function useCardFlow(setMessages: SetMessages, recordOutcome: RecordOutcome, failed: string): CardFlow {
  const [busy, setBusy] = useState<string | null>(null);
  const running = useRef(new Set<string>());
  const saved = useRef(new Set<string>());
  const lastSaved = useRef(0);
  const offered = useRef<DraftOffer | null>(null);

  const answer = useCallback((card: CardRef, res: CardRunResult) => {
    const reply: ChatMessage = { role: 'assistant', content: res.reply, at: Date.now(), local: { card, ...(res.retry ? { retry: true } : {}) } };
    setMessages((prev) => {
      const at = prev.findIndex((m) => m.local?.pending && cardKey(m.local.card) === cardKey(card));
      if (at < 0) return [...prev, reply];
      const copy = [...prev];
      copy[at] = reply;
      return copy;
    });
    if (res.outcome) recordOutcome(card.messageId, card.toolIndex, { ...res.outcome, inChat: true });
  }, [setMessages, recordOutcome]);

  const run = useCallback(async (card: CardRef, label: string, runner: CardRunner) => {
    const key = cardKey(card);
    if (running.current.has(key) || saved.current.has(key)) return false;
    running.current.add(key);
    setBusy(key);
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: label, at: Date.now(), local: { card } },
      { role: 'assistant', content: '', local: { card, pending: true } },
    ]);
    let res: CardRunResult;
    try {
      res = await runner();
    } catch {
      res = { reply: failed, retry: true };
    }
    if (res.outcome?.status === 'saved') { saved.current.add(key); lastSaved.current = Date.now(); }
    answer(card, res);
    running.current.delete(key);
    setBusy(null);
    return true;
  }, [setMessages, answer, failed]);

  const offer = useCallback((next: DraftOffer | null) => { offered.current = next; }, []);

  const typed = useCallback((text: string) => {
    if (!isApproval(text)) return false;
    const draft = offered.current;
    const waiting = draft && !saved.current.has(cardKey(draft.card));
    if (!waiting && Date.now() - lastSaved.current < SAVED_ECHO_MS) return true; // the same yes again, not a new one
    if (!draft) return false;
    const key = cardKey(draft.card);
    if (running.current.has(key)) return true; // the first yes is saving it: one item
    if (saved.current.has(key)) return false;
    if (!fresh(draft)) {
      offered.current = null;
      const at = Date.now();
      setMessages((prev) => [
        ...prev,
        { role: 'user', content: text.trim(), at, local: { card: draft.card } },
        { role: 'assistant', content: draft.gone, at, local: { card: draft.card } },
      ]);
      return true;
    }
    void run(draft.card, text.trim(), draft.save);
    return true;
  }, [run, setMessages]);

  const hasDraft = useCallback(() => {
    const draft = offered.current;
    return Boolean(draft && fresh(draft) && !saved.current.has(cardKey(draft.card)));
  }, []);
  const addLocal = useCallback((added: ChatMessage[]) => setMessages((prev) => [...prev, ...added]), [setMessages]);

  return { busy, run, offer, typed, hasDraft, addLocal };
}

export const CardFlowContext = createContext<CardFlow | null>(null);
export const useCardFlowContext = () => useContext(CardFlowContext);
