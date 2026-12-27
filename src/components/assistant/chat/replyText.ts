/**
 * A message as plain text, with its data lines (seen-salem-chat-round2-task.md, phase 1-b item 6): what is
 * copied, quoted and searched is Salem's words and the data under them, not his words alone.
 */
import type { TFunction } from 'i18next';
import { markdownToPlainText } from '../markdown';
import type { ChatMessage } from '../types';
import { sectionsToPlainText, toolSections } from './toolText';
import { draftSections } from '../inventory/draftText';

export const isDataTool = (name: string) => name !== 'guidedTour' && name !== 'draftInventoryItem' && name !== 'draftInventoryImport';

export function replyPlainText(m: ChatMessage, t: TFunction, locale: string): string {
  if (m.role === 'user') return m.attachment ? m.attachment.name : m.content;
  const data = (m.toolResults || []).filter((r) => isDataTool(r.name))
    .map((r) => sectionsToPlainText(toolSections(r.name, r.result, { t, locale }), t))
    .filter(Boolean);
  // The draft is words in the bubble now (seen-salem-chat-buttons-task.md): copied, quoted and searched with the rest.
  const drafts = (m.toolResults || []).filter((r) => r.name === 'draftInventoryItem' && r.result?.ready && r.result?.draft && !r.result?.denied)
    .map((r) => sectionsToPlainText(draftSections(r.result.draft, t), t));
  return [markdownToPlainText(m.content || ''), ...data, ...drafts].filter(Boolean).join('\n\n');
}
