// seen-salem-employee-task.md, phase 1 items 2 and 3: what happens to Salem's
// reply after the model has finished and before the person sees it. Cleaned
// (salemReplyGuard), its numbers checked against the data (salemNumberCheck);
// a wrong number gets one more try, and a second wrong one gets the ready text
// from the data (salemFallback).
import { logger } from './logger.ts';
import { cleanSalemReply } from './salemReplyGuard.ts';
import { allowedNumbers, unsupportedNumbers } from './salemNumberCheck.ts';
import { fallbackReply } from './salemFallback.ts';

type ToolResult = { name: string; result: unknown };

// Tools whose result is shop data Salem has to say in words (not a draft or a tour).
const ACTION_TOOLS = new Set(['guidedTour', 'draftInventoryItem', 'draftInventoryImport']);

export interface PolishInput {
  text: string;
  toolResults: ToolResult[];
  /** What was said in the chat so far (both sides). */
  chatTexts: string[];
  /** The instructions the model had (today's date, the time). */
  instructionText?: string;
  /** Today in the shop's time, YYYY-MM-DD. */
  today: string;
  /** One more try, told what was wrong; returns the new reply. */
  retry: (note: string) => Promise<string>;
}

export interface PolishResult { text: string; outcome: 'ok' | 'retried' | 'fallback' }

export function retryNote(wrong: string[]): string {
  return `ردك اللي كتبته فيه أرقام ما هي في نتائج الأدوات ولا في المحادثة: ${wrong.join('، ')}. اكتب الرد من جديد بنفس الأسلوب، وقل الأرقام زي ما هي في نتائج الأدوات بالضبط، ولا تجمع ولا تحسب شي بنفسك. لو الرقم ما عندك لا تذكره.`;
}

export async function polishSalemReply(input: PolishInput): Promise<PolishResult> {
  const dataResults = input.toolResults.filter((r) => !ACTION_TOOLS.has(r.name));
  const allowed = allowedNumbers(input.toolResults.map((r) => r.result), [...input.chatTexts, input.instructionText || '', input.today]);
  const fallback = (): PolishResult => ({ text: cleanSalemReply(fallbackReply(dataResults as any, input.today)), outcome: 'fallback' });

  const first = cleanSalemReply(input.text);
  if (!first) return dataResults.length ? fallback() : { text: '', outcome: 'ok' };
  const wrong = unsupportedNumbers(first, allowed);
  if (!wrong.length) return { text: first, outcome: 'ok' };

  logger.warn({ count: wrong.length }, '[salem-numbers] a number with no source; trying once more');
  try {
    const second = cleanSalemReply(await input.retry(retryNote(wrong)));
    if (second && !unsupportedNumbers(second, allowed).length) return { text: second, outcome: 'retried' };
  } catch (err) {
    logger.error({ err }, '[salem-numbers] the second try failed');
  }
  logger.warn({ count: wrong.length }, '[salem-numbers] still wrong; the ready text from the data');
  return fallback();
}
