/**
 * What the employee did with a Salem draft card (seen-salem-actions-inventory-task.md, phase 3): kept on
 * the card's tool result, and told to Salem with the reply it belongs to on the next question -- the
 * "hidden line" the task asks for. The chat never shows it.
 */
import type { CardOutcome, ChatMessage } from '../types';

export function withOutcome(messages: ChatMessage[], messageId: string, toolIndex: number, outcome: CardOutcome): ChatMessage[] {
  return messages.map((m) => (m.id !== messageId || !m.toolResults?.[toolIndex] ? m : {
    ...m,
    toolResults: m.toolResults.map((tr, i) => (i === toolIndex ? { ...tr, outcome } : tr)),
  }));
}

/** A message as Salem gets it: its words, then a line for each card outcome. */
export function requestContent(m: ChatMessage): string {
  const notes = (m.toolResults || []).flatMap((tr) => (tr.outcome ? [`[${tr.outcome.note}]`] : []));
  return [m.content, ...notes].filter(Boolean).join('\n');
}
