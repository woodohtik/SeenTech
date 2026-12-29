// seen-salem-employee-task.md, phase 1: the chat route's finishing step for
// Salem's reply (streamAssistantReply's `finish`). polishSalemReply cleans and
// checks it; the one more try asks the same model again with the tool results
// it already has (no tool runs again), told which numbers were wrong.
import type { ReplyDraft } from './assistantReply.ts';
import type { InstructionPart } from './assistantPrompt.ts';
import { polishSalemReply } from './salemPolish.ts';
import { loadAi } from './assistantTurn.ts';
import { shopToday } from './assistantContext.ts';
import type { UsageMeter } from './assistantUsage.ts';

/**
 * The turn's messages without the words of its last reply: the tool calls and
 * results stay, so the model answers again from the same data (and the list
 * does not end on an assistant message, which some providers would continue).
 */
export function withoutFinalText(messages: any[]): any[] {
  const out = [...(messages || [])];
  const last = out[out.length - 1];
  if (!last || last.role !== 'assistant') return out;
  if (typeof last.content === 'string') return out.slice(0, -1);
  // cantAnswer has no result (phase 4): a call left without one would stop the second try.
  const rest = (last.content || []).filter((part: any) => part?.type !== 'text' && part?.type !== 'reasoning' && !(part?.type === 'tool-call' && part?.toolName === 'cantAnswer'));
  return rest.length ? [...out.slice(0, -1), { ...last, content: rest }] : out.slice(0, -1);
}

export interface SalemFinishOptions {
  instructions: InstructionPart[];
  /** The conversation the model was given (with any quote). */
  messages: Array<{ role: string; content: any }>;
  tools: any;
  temperature?: number;
  maxOutputTokens?: number;
  /** seen-assistant-admin-task.md, phase 1: the second go's calls go in the same try. */
  usage?: Pick<UsageMeter, 'addResult'>;
}

export function buildSalemFinish(opts: SalemFinishOptions) {
  return async (draft: ReplyDraft): Promise<string> => {
    const out = await polishSalemReply({
      text: draft.text,
      toolResults: draft.toolResults,
      // What the person wrote only: a number Salem said before is not a source (the 40 questions
      // on staging: «3 زباين» reused from «3 أصناف»). A follow-up fetches the data again.
      chatTexts: opts.messages.filter((m) => m.role === 'user').map((m) => (typeof m.content === 'string' ? m.content : '')),
      // The moment part only (the person, today, the page): the persona's examples are not data.
      instructionText: opts.instructions.slice(1).map((i) => String(i.content)).join('\n'),
      today: shopToday(),
      retry: async (note) => {
        const { generateText, stepCountIs } = await loadAi();
        // The first try called a tool: answer again from its results, no tool runs again.
        // It called none: this one may fetch the data.
        const usedTools = draft.toolResults.length > 0;
        const result: any = await generateText({
          model: draft.model,
          instructions: [...opts.instructions, { role: 'system', content: note }],
          messages: [...opts.messages, ...withoutFinalText(draft.responseMessages)] as any,
          tools: opts.tools,
          ...(usedTools ? { toolChoice: 'none' as const } : { stopWhen: stepCountIs(3) }),
          temperature: opts.temperature,
          maxOutputTokens: opts.maxOutputTokens,
        });
        opts.usage?.addResult(result);
        const toolResults = (result.steps || []).flatMap((s: any) => (s.toolResults || []).map((r: any) => ({ name: r.toolName, result: r.output })));
        return { text: result.text, toolResults };
      },
    });
    return out.text;
  };
}
