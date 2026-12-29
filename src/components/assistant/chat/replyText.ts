/**
 * A message as plain text: what is copied, quoted and searched is what its bubble shows. Since
 * seen-salem-employee-task.md, phase 1, that is Salem's words -- the data in them, no list under them -- and
 * the draft's lines; the tools' data is not on screen, so it is not searched either (it made the search count
 * a name twice that the chat showed once).
 */
import type { TFunction } from 'i18next';
import { markdownToPlainText } from '../markdown';
import type { ChatMessage } from '../types';
import { sectionsToPlainText } from './toolText';
import { draftSections } from '../inventory/draftText';

export function replyPlainText(m: ChatMessage, t: TFunction, _locale?: string): string {
  if (m.role === 'user') return m.attachment ? m.attachment.name : m.content;
  // The draft is words in the bubble now (seen-salem-chat-buttons-task.md): copied, quoted and searched with the rest.
  const drafts = (m.toolResults || []).filter((r) => r.name === 'draftInventoryItem' && r.result?.ready && r.result?.draft && !r.result?.denied)
    .map((r) => sectionsToPlainText(draftSections(r.result.draft, t), t));
  return [markdownToPlainText(m.content || ''), ...drafts].filter(Boolean).join('\n\n');
}
