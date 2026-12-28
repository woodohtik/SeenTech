/**
 * Salem's draft and file inside his bubble: words only (seen-salem-chat-buttons-task.md, phase 2), ending with his
 * question «أحفظه؟» or «أضيفهم؟» (seen-salem-employee-task.md, phase 3). Which draft waits for the yes is
 * actionHost's to say.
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

/** Salem's question after the draft; the time sits at its end. */
function Ask({ text, timeSpace }: { text: string; timeSpace?: boolean }) {
  return <p className="m-0 mt-[1.2em]">{text}{timeSpace && <TimeSpace />}</p>;
}

function ImportText({ result, timeSpace, highlight, ask }: { result: any; timeSpace?: boolean; highlight?: string; ask?: boolean }) {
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
  const asking = Boolean(ask && rows?.some((r) => r.status === 'valid'));
  return (
    <>
      <SectionsText name="draftInventoryImport" sections={importSections(file.name, rows, t)} highlight={highlight} timeSpace={timeSpace && !asking} />
      {asking && <Ask text={t('ai.inventory.ask_add')} timeSpace={timeSpace} />}
    </>
  );
}

/** `ask`: the employee may add items (inventory.create), so Salem asks whether to save it. */
export function ActionText({ tool, timeSpace, highlight, ask }: { tool: ToolResult; timeSpace?: boolean; highlight?: string; ask?: boolean }) {
  const { t } = useTranslation();
  if (tool.result?.denied || !tool.result?.ready) return null; // Salem says a refusal, or what is missing, in words
  if (tool.name === 'draftInventoryImport') return <ImportText result={tool.result} timeSpace={timeSpace} highlight={highlight} ask={ask} />;
  if (!tool.result.draft) return null;
  return (
    <>
      <SectionsText name="draftInventoryItem" sections={draftSections(tool.result.draft, t)} highlight={highlight} timeSpace={timeSpace && !ask} />
      {ask && <Ask text={t('ai.inventory.ask_save')} timeSpace={timeSpace} />}
    </>
  );
}

export interface ActionHost {
  index: number;
  card: CardRef;
  tool: ToolResult;
  /** When Salem asked: the draft, or his answer to a save that failed. */
  at: number;
  /** Made in this visit (a reopened one is gone). */
  live: boolean;
}

/** Yours and not the page's own (a photo): what you said after Salem's question ends it. */
const yourWords = (m: ChatMessage) => m.role === 'user' && !m.local && !m.aside;

/**
 * The draft that waits for a yes, if any: the newest of the conversation (an older one goes when a new one
 * comes), ready, allowed, neither saved nor said to be gone, and nothing of yours after its question -- other
 * words go to Salem and end it. After a save that failed it waits again, from Salem's answer.
 */
export function actionHost(messages: ChatMessage[]): ActionHost | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    const toolIndex = (m.toolResults || []).map((tr) => isInventoryActionTool(tr.name)).lastIndexOf(true);
    if (m.local || toolIndex < 0) continue;
    const tool = m.toolResults![toolIndex];
    if (!m.id || tool.outcome || tool.result?.denied || !tool.result?.ready) return null;
    const card = { messageId: m.id, toolIndex };
    const later = messages.slice(i + 1);
    if (later.some(yourWords)) return null;
    // Salem's own answers about it; while a save runs («يكتب…») it still waits, so a second yes is caught.
    const answers = later.map((x, j) => [x, i + 1 + j] as const)
      .filter(([x]) => x.role === 'assistant' && x.local && cardKey(x.local.card) === cardKey(card));
    const settled = answers.filter(([x]) => !x.local!.pending);
    const live = Boolean(tool.live);
    if (settled.length === 0) return { index: i, card, tool, at: m.at ?? 0, live };
    const [last, at] = settled[settled.length - 1];
    if (!last.local!.retry) return null;
    return { index: at, card, tool, at: last.at ?? 0, live };
  }
  return null;
}
