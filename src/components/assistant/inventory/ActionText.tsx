/**
 * Salem's draft and file inside his bubble: words only (seen-salem-chat-buttons-task.md, phase 2). The buttons
 * are under the bubble (ActionButtons.tsx); which message holds them is actionHost's to say.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { CardRef, ChatMessage, ToolResult } from '../types';
import { SectionsText } from '../chat/ToolMessage';
import { TimeSpace } from '../chat/Bubble';
import { draftSections, importSections } from './draftText';
import { useImportRows } from './useImportRows';
import { cardKey } from './useCardFlow';
import { isInventoryActionTool } from './InventoryActionCard';

function ImportText({ result, timeSpace, highlight }: { result: any; timeSpace?: boolean; highlight?: string }) {
  const { t } = useTranslation();
  const { file, rows } = useImportRows(result);
  if (!file) {
    return (
      <p className="m-0 text-[15px] leading-[20px]">
        <strong className="font-semibold">{t('ai.inventory.import_title')}</strong>
        <span className="block text-[var(--sc-muted)]">{t('ai.inventory.reattach')}{timeSpace && <TimeSpace />}</span>
      </p>
    );
  }
  return <SectionsText name="draftInventoryImport" sections={importSections(file.name, rows, t)} highlight={highlight} timeSpace={timeSpace} />;
}

export function ActionText({ tool, timeSpace, highlight }: { tool: ToolResult; timeSpace?: boolean; highlight?: string }) {
  const { t } = useTranslation();
  if (tool.result?.denied || !tool.result?.ready) return null; // Salem says a refusal, or what is missing, in words
  if (tool.name === 'draftInventoryImport') return <ImportText result={tool.result} timeSpace={timeSpace} highlight={highlight} />;
  if (!tool.result.draft) return null;
  return <SectionsText name="draftInventoryItem" sections={draftSections(tool.result.draft, t)} highlight={highlight} timeSpace={timeSpace} />;
}

export interface ActionHost { index: number; card: CardRef; tool: ToolResult }

/**
 * Where the draft's buttons show, if anywhere: under the newest draft of the conversation (an older one's go
 * when a new one comes), while it is live (not reopened from history), ready, allowed, and neither saved nor
 * cancelled. Once pressed they go -- «عدّل» included -- and come back only under Salem's answer to a save
 * that failed.
 */
export function actionHost(messages: ChatMessage[]): ActionHost | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    const toolIndex = (m.toolResults || []).map((tr) => isInventoryActionTool(tr.name)).lastIndexOf(true);
    if (m.local || toolIndex < 0) continue;
    const tool = m.toolResults![toolIndex];
    if (!m.id || !tool.live || tool.outcome || tool.result?.denied || !tool.result?.ready) return null;
    const card = { messageId: m.id, toolIndex };
    const after = messages.slice(i + 1).map((x, j) => [x, i + 1 + j] as const).filter(([x]) => x.local && cardKey(x.local.card) === cardKey(card));
    if (after.length === 0) return { index: i, card, tool };
    const [lastLocal, at] = after[after.length - 1];
    return lastLocal.local!.retry ? { index: at, card, tool } : null;
  }
  return null;
}

/** The draft a local answer is about (for «افتح شاشة الإضافة»). */
export function draftFor(messages: ChatMessage[], card: CardRef) {
  return messages.find((m) => m.id === card.messageId)?.toolResults?.[card.toolIndex]?.result?.draft;
}
