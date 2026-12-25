/**
 * Which of Salem's inventory cards a tool result gets (seen-salem-actions-inventory-task.md, phase 3),
 * and the attached file as the employee's own bubble (phase 4).
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FileSpreadsheet } from 'lucide-react';
import type { CardOutcome, ChatMessage, ToolResult } from '../types';
import { InventoryDraftCard } from './InventoryDraftCard';
import { InventoryImportCard } from './InventoryImportCard';

export type CardOutcomeHandler = (messageId: string, toolIndex: number, outcome: CardOutcome) => void;

export const isInventoryActionTool = (name: string) => name === 'draftInventoryItem' || name === 'draftInventoryImport';

export function InventoryActionCard({ messageId, toolIndex, tool, onCardOutcome, onNavigate }: {
  messageId?: string;
  toolIndex: number;
  tool: ToolResult;
  onCardOutcome?: CardOutcomeHandler;
  onNavigate?: () => void;
}) {
  const onOutcome = (outcome: CardOutcome) => { if (messageId) onCardOutcome?.(messageId, toolIndex, outcome); };
  if (tool.result?.denied) return null; // Salem says the refusal in words
  if (tool.name === 'draftInventoryImport') {
    return <InventoryImportCard result={tool.result} outcome={tool.outcome} onOutcome={onOutcome} onNavigate={onNavigate} />;
  }
  return <InventoryDraftCard result={tool.result} outcome={tool.outcome} restored={!tool.live} onOutcome={onOutcome} onNavigate={onNavigate} />;
}

/** The attached spreadsheet in the employee's bubble: its name and size (the summary is for Salem). */
export function AttachmentChip({ attachment }: { attachment: NonNullable<ChatMessage['attachment']> }) {
  const { t } = useTranslation();
  const kb = attachment.size / 1024;
  const size = kb < 1024
    ? t('ai.inventory.attach_size_kb', { size: Math.max(1, Math.round(kb)) })
    : t('ai.inventory.attach_size_mb', { size: (kb / 1024).toFixed(1) });
  return (
    <span className="flex items-center gap-2 min-w-0">
      <FileSpreadsheet size={28} className="shrink-0 text-success" aria-hidden="true" />
      <span className="flex flex-col min-w-0">
        <span className="font-medium truncate" dir="auto">{attachment.name}</span>
        <span className="text-sm text-[var(--sc-muted)]">{size}</span>
      </span>
    </span>
  );
}
