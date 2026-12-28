// seen-salem-employee-task.md, phase 1: the chat route's finishing step for
// Salem's reply (streamAssistantReply's `finish`). polishSalemReply cleans and
// checks it; the one more try asks the same model again with the tool results
// it already has (no tool runs again), told which numbers were wrong.
import type { ReplyDraft } from './assistantReply.ts';
import type { InstructionPart } from './assistantPrompt.ts';
import { polishSalemReply } from './salemPolish.ts';
import { loadAi } from './assistantTurn.ts';
import { shopToday } from './assistantContext.ts';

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
  const rest = (last.content || []).filter((part: any) => part?.type !== 'text' && part?.type !== 'reasoning');
  return rest.length ? [...out.slice(0, -1), { ...last, content: rest }] : out.slice(0, -1);
}

export interface SalemFinishOptions {
  instructions: InstructionPart[];
  /** The conversation the model was given (with any quote). */
  messages: Array<{ role: string; content: any }>;
  tools: any;
  temperature?: number;
  maxOutputTokens?: number;
}

export function buildSalemFinish(opts: SalemFinishOptions) {
  return async (draft: ReplyDraft): Promise<string> => {
    const out = await polishSalemReply({
      text: draft.text,
      toolResults: draft.toolResults,
      chatTexts: opts.messages.map((m) => (typeof m.content === 'string' ? m.content : '')),
      // The moment part only (the person, today, the page): the persona's examples are not data.
      instructionText: opts.instructions.slice(1).map((i) => String(i.content)).join('\n'),
      today: shopToday(),
      retry: async (note) => {
        const { generateText } = await loadAi();
        const result = await generateText({
          model: draft.model,
          instructions: [...opts.instructions, { role: 'system', content: note }],
          messages: [...opts.messages, ...withoutFinalText(draft.responseMessages)] as any,
          tools: opts.tools,
          toolChoice: 'none',
          temperature: opts.temperature,
          maxOutputTokens: opts.maxOutputTokens,
        });
        return result.text;
      },
    });
    return out.text;
  };
}
