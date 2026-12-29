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
const DENIED_WORDS = 'هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها';
const NOT_HERE = 'هذي ما عندي خبر عنها، تلقاها في صفحتها بالنظام';

/** «ما تطلع لك» is said only when a tool refused; with no refusal there is simply no tool for it. */
function withoutFalseRefusal(text: string, results: ToolResult[]): string {
  if (!text.includes('ما تطلع لك')) return text;
  if (results.some((r) => (r.result as { denied?: boolean } | null)?.denied)) return text;
  return text.includes(DENIED_WORDS) ? text.replace(DENIED_WORDS, NOT_HERE) : NOT_HERE;
}

export interface PolishInput {
  text: string;
  toolResults: ToolResult[];
  /** What the person wrote in the chat (Salem's own earlier words are not a source). */
  chatTexts: string[];
  /** The instructions the model had (today's date, the time). */
  instructionText?: string;
  /** Today in the shop's time, YYYY-MM-DD. */
  today: string;
  /** One more try, told what was wrong; returns the new reply, with any tool it called. */
  retry: (note: string) => Promise<string | { text: string; toolResults?: ToolResult[] }>;
}

export interface PolishResult { text: string; outcome: 'ok' | 'retried' | 'fallback' }

export function retryNote(wrong: string[]): string {
  return `ردك اللي كتبته فيه أرقام ما هي في نتائج الأدوات ولا في المحادثة: ${wrong.join('، ')}. اكتب الرد من جديد بنفس الأسلوب، وقل الأرقام زي ما هي في نتائج الأدوات بالضبط، ولا تجمع ولا تحسب شي بنفسك. لو ما جبت البيانات من الأداة استدعها الحين، ولو الرقم ما عندك لا تذكره.`;
}

export async function polishSalemReply(input: PolishInput): Promise<PolishResult> {
  let dataResults = input.toolResults.filter((r) => !ACTION_TOOLS.has(r.name));
  const texts = [...input.chatTexts, input.instructionText || '', input.today];
  let allowed = allowedNumbers(input.toolResults.map((r) => r.result), texts);
  const fallback = (): PolishResult => ({ text: cleanSalemReply(fallbackReply(dataResults as any, input.today)), outcome: 'fallback' });

  const first = withoutFalseRefusal(cleanSalemReply(input.text), input.toolResults);
  if (!first) return dataResults.length ? fallback() : { text: '', outcome: 'ok' };
  const wrong = unsupportedNumbers(first, allowed);
  if (!wrong.length) return { text: first, outcome: 'ok' };

  logger.warn({ count: wrong.length }, '[salem-numbers] a number with no source; trying once more');
  try {
    const answer = await input.retry(retryNote(wrong));
    const again = typeof answer === 'string' ? { text: answer, toolResults: [] as ToolResult[] } : { text: answer.text, toolResults: answer.toolResults || [] };
    if (again.toolResults.length) {
      // The second try fetched the data (the first called no tool): what it returned counts too.
      const all = [...input.toolResults, ...again.toolResults];
      allowed = allowedNumbers(all.map((r) => r.result), texts);
      dataResults = all.filter((r) => !ACTION_TOOLS.has(r.name));
    }
    const second = cleanSalemReply(again.text);
    if (second && !unsupportedNumbers(second, allowed).length) return { text: second, outcome: 'retried' };
  } catch (err) {
    logger.error({ err }, '[salem-numbers] the second try failed');
  }
  logger.warn({ count: wrong.length }, '[salem-numbers] still wrong; the ready text from the data');
  return fallback();
}
