// seen-assistant-admin-task.md, phase 4: the questions Salem couldn't answer.
//
// - cantAnswer: a tool with no execute. Salem writes its reply to the person first, then calls it in the same
//   reply; with no execute the SDK stops there (ai 7, docs/03-agents/04-loop-control.mdx: «a tool that is
//   invoked does not have an execute function»), so there is no second call to the provider. Nothing of it
//   reaches the page (assistantReply.ts).
// - The server records a technical failure itself (a provider that failed, a tool error), not trusting the model.
// - The question is hidden (phones, emails, 4+ digits) and grouped in the database (assistant_record_unanswered).
// - The answers the founder taught go in the fixed part of the instructions, for every shop.
import { logger } from './logger.ts';

export const UNANSWERED_REASONS = ['cant_do', 'no_data', 'no_explain', 'not_understood', 'technical', 'outside'] as const;
export type UnansweredReason = (typeof UNANSWERED_REASONS)[number];

/** Said by the server when Salem called cantAnswer and wrote nothing (phase 4 item 2). */
export const CANT_ANSWER_REPLY = 'ما أقدر أجاوبك على هذي الحين.';

export const CANT_ANSWER_NOTE = `

  لو ما قدرت تجاوب، اكتب ردك للشخص أول بكلامك، وبعده استدعِ cantAnswer في نفس الرد، بالسبب وموضوع عام قصير بدون أسماء ولا أرقام:
  - cant_do: يبغى شي ما تقدر تسويه. no_data: ما عندك هالبيانات. no_explain: ما تعرف الشرح.
  - not_understood: ما فهمت السؤال. outside: خارج سين.
  - لا تستدعها لو رجع الجواب صحيح وفاضي (ما فيه طلبات متأخرة)، ولا لو سألت عن تفصيل ناقص، ولا لو الأداة رفضت لصلاحية الموظف، ولا عن الحد اليومي.`;

export function buildCantAnswerTool(z: any, tool: any) {
  return {
    cantAnswer: tool({
      description: 'بعد ما تكتب ردك: سجّل إن السؤال ما قدرت تجاوبه. ما ترجع شي، ولا تكتب بعدها.',
      inputSchema: z.object({
        reason: z.enum(UNANSWERED_REASONS).describe('السبب'),
        topic: z.string().max(40).describe('موضوع عام قصير، بدون أسماء ولا أرقام، مثل: تعديل فاتورة'),
      }),
    }),
  };
}

/**
 * The persona's fixed lines (assistantReply.ts), said when Salem can't answer. On staging (29 Dec, 40 questions)
 * flash-lite said them and never called cantAnswer, so the server records them itself, with one topic per reason.
 */
export const FIXED_LINES = {
  no_data: 'هذي ما عندي خبر عنها',
  cant_do: 'هذي تسويها أنت من صفحتها',
  not_understood: 'ما فهمت عليك', // the persona's example: «ما فهمت عليك، وش تقصد؟»
  outside: 'أنا هنا لشغل المحل بس', // its scope rule
} as const;
type FixedReason = keyof typeof FIXED_LINES;
export const SERVER_TOPICS: Record<FixedReason, string> = {
  no_data: 'سأل عن شي ما عنده بياناته',
  cant_do: 'طلب شي ما يقدر يسويه',
  not_understood: 'سؤال ما فهمه',
  outside: 'سؤال برا شغل سين',
};

function fixedLine(text: string): FixedReason | null {
  return (Object.keys(FIXED_LINES) as FixedReason[]).find((r) => text.includes(FIXED_LINES[r])) ?? null;
}

export interface ReplyOutcome {
  text: string;
  toolErrors: string[];
  cantAnswer?: { reason?: string; topic?: string } | null;
}

/** What one reply leaves in the list: Salem's own call first, else a technical failure the server saw, else one of its fixed lines, else nothing. */
export function unansweredFrom(reply: ReplyOutcome | null): { reason: UnansweredReason; topic: string; source: 'salem' | 'server' } | null {
  if (!reply) return { reason: 'technical', topic: 'خطأ تقني: المزوّد', source: 'server' };
  const said = reply.cantAnswer;
  if (said && (UNANSWERED_REASONS as readonly string[]).includes(String(said.reason))) {
    return { reason: said.reason as UnansweredReason, topic: String(said.topic || '').slice(0, 40), source: 'salem' };
  }
  if (reply.toolErrors.length) return { reason: 'technical', topic: `خطأ تقني: ${reply.toolErrors[0]}`.slice(0, 40), source: 'server' };
  const line = fixedLine(reply.text || '');
  if (line) return { reason: line, topic: SERVER_TOPICS[line], source: 'server' };
  return null;
}

type Db = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }> };

/** Called once the reply is done; a failure to record is logged, never the person's problem. */
export function unansweredRecorder(db: Db, turn: { tenantId: string; question: string; page?: unknown; channel?: 'app' | 'whatsapp'; input?: 'text' | 'voice' }) {
  return async (reply: ReplyOutcome | null): Promise<void> => {
    const what = unansweredFrom(reply);
    if (!what || !turn.question.trim()) return;
    const page = typeof turn.page === 'string' && /^[a-z0-9_/-]{1,32}$/i.test(turn.page) ? turn.page : null;
    try {
      const { error } = await db.rpc('assistant_record_unanswered', {
        p: { tenant_id: turn.tenantId, question: turn.question.slice(0, 1000), reply: (reply?.text || '').slice(0, 300), reason: what.reason,
          topic: what.topic, page, channel: turn.channel ?? 'app', input: turn.input ?? 'text', source: what.source },
      });
      if (error) throw new Error(error.message);
    } catch (err) {
      logger.error({ err }, '[assistant-unanswered] recording failed');
    }
  };
}

/** The taught answers, as the fixed part of the instructions takes them. Empty when there are none. */
export function taughtAnswersBlock(rows: Array<{ question: string; answer: string }> | null | undefined): string {
  if (!rows?.length) return '';
  const lines = rows.map((r) => `- سؤال: ${r.question.trim()}\n  الجواب: ${r.answer.trim()}`);
  return `\n\n  أجوبة من فريق سين لأسئلة تتكرر، جاوب منها بكلامك لما ينسأل عنها:\n${lines.join('\n')}`;
}

/** About how many tokens a text adds to every message (Arabic runs near 3 letters a token). */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3);
