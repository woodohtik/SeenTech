/**
 * A press on a draft's button is a message (seen-salem-chat-buttons-task.md, phase 3). In order:
 *   1. the buttons go at once (the list hides them while a press is open), your bubble says the button's words,
 *      and Salem «يكتب…»;
 *   2. the save runs -- the add screen's own createInventoryItem / writeProductImportRows, in this page with the
 *      employee's session (the runner, ActionButtons.tsx); Salem never saves;
 *   3. only then Salem's answer replaces «يكتب…»: «تم، انضاف…» after a save that worked, «ما انحفظ…» with the
 *      buttons back under it after one that did not.
 * One press at a time for a draft, and none after its save worked: a second click, or «احفظ» typed while the
 * first runs, does nothing -- one item, not two. These messages send no request and use no message of the day.
 */
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { CardOutcome, CardRef, ChatMessage, LocalMeta } from '../types';

export interface CardRunResult {
  reply: string;
  outcome?: CardOutcome;
  /** It failed: the buttons come back under the answer. */
  retry?: boolean;
  link?: LocalMeta['link'];
}
export type CardRunner = () => Promise<CardRunResult>;

export interface CardFlow {
  /** The draft whose press is running, if any. */
  busy: string | null;
  run: (card: CardRef, label: string, runner: CardRunner) => Promise<boolean>;
  /** The draft whose buttons show offers its buttons' words, so typing one alone is the same as pressing it. */
  register: (commands: Record<string, () => void> | null) => void;
  /** Your text, if it is exactly a shown button's words: pressed, and true. */
  typed: (text: string) => boolean;
  /** Salem's answer without a press (the add screen saved the draft after «عدّل»). */
  say: (card: CardRef, reply: string, outcome?: CardOutcome) => void;
  /** A draft's buttons show now (seen-salem-employee-task.md, phase 2: a photo goes with it). */
  hasDraft: () => boolean;
  /** Messages that send no request and use no message of the day (a photo, and Salem's ready line about it). */
  addLocal: (messages: ChatMessage[]) => void;
}

export const cardKey = (card: CardRef) => `${card.messageId}:${card.toolIndex}`;

type SetMessages = (update: (prev: ChatMessage[]) => ChatMessage[]) => void;
type RecordOutcome = (messageId: string, toolIndex: number, outcome: CardOutcome) => void;

/** `failed`: Salem's words for a save that failed without its own (a runner that threw). */
export function useCardFlow(setMessages: SetMessages, recordOutcome: RecordOutcome, failed: string): CardFlow {
  const [busy, setBusy] = useState<string | null>(null);
  const running = useRef(new Set<string>());
  const saved = useRef(new Set<string>());
  const commands = useRef<Record<string, () => void> | null>(null);

  const answer = useCallback((card: CardRef, res: CardRunResult) => {
    const reply: ChatMessage = {
      role: 'assistant', content: res.reply, at: Date.now(),
      local: { card, ...(res.retry ? { retry: true } : {}), ...(res.link ? { link: res.link } : {}) },
    };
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
    if (res.outcome?.status === 'saved') saved.current.add(key);
    answer(card, res);
    running.current.delete(key);
    setBusy(null);
    return true;
  }, [setMessages, answer, failed]);

  const register = useCallback((next: Record<string, () => void> | null) => { commands.current = next; }, []);
  const typed = useCallback((text: string) => {
    const press = commands.current?.[text.trim()];
    if (!press) return false;
    press();
    return true;
  }, []);
  const say = useCallback((card: CardRef, reply: string, outcome?: CardOutcome) => {
    if (outcome?.status === 'saved') saved.current.add(cardKey(card));
    answer(card, { reply, outcome });
  }, [answer]);

  const hasDraft = useCallback(() => commands.current !== null, []);
  const addLocal = useCallback((added: ChatMessage[]) => setMessages((prev) => [...prev, ...added]), [setMessages]);

  return { busy, run, register, typed, say, hasDraft, addLocal };
}

export const CardFlowContext = createContext<CardFlow | null>(null);
export const useCardFlowContext = () => useContext(CardFlowContext);
