/**
 * The paperclip in Salem's message box (seen-salem-actions-inventory-task.md, phase 4): shown only to
 * someone allowed to add items (the panel decides). The spreadsheet is read here, in the page; the rows
 * stay in this page's memory, and Salem gets only the summary with the first 5 rows.
 */
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Paperclip } from 'lucide-react';
import { useToast } from '../../../contexts/ToastContext';
import type { ChatMessage } from '../types';
import { useInventoryActionContext } from './useInventoryActionContext';
import { useImportReasons } from './useImportReasons';
import { IMPORT_ACCEPT, importFileProblem, readSheet, rememberImportFile, summarizeImport } from './importFile';

export function AttachButton({ onSend, disabled }: { onSend: (summary: string, extra: Pick<ChatMessage, 'attachment'>) => boolean | void; disabled?: boolean }) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const ctx = useInventoryActionContext();
  const { aliases, reasons } = useImportReasons();
  const { error: toastError } = useToast();
  const [reading, setReading] = useState(false);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = importFileProblem(file);
    if (problem) { toastError(t(problem === 'size' ? 'ai.inventory.attach_too_big' : 'ai.inventory.attach_bad_type')); return; }
    setReading(true);
    try {
      const [sheet, taken] = await Promise.all([readSheet(file), ctx.loadTaken()]);
      const id = `f-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      rememberImportFile(id, file.name, sheet);
      const summary = summarizeImport(id, file.name, sheet, {
        aliases, categoryOptions: ctx.categoryOptions, existingSkus: taken.skus, existingBarcodes: taken.barcodes, reasons,
      });
      onSend(summary, { attachment: { name: file.name, size: file.size } });
    } catch {
      toastError(t('ai.inventory.attach_unreadable'));
    } finally {
      setReading(false);
    }
  };

  return (
    <>
      <input ref={inputRef} type="file" accept={IMPORT_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" data-attach-input="" onChange={onPick} />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || reading}
        aria-label={t('ai.inventory.attach')}
        title={t('ai.inventory.attach')}
        className="shrink-0 -me-2 w-11 h-11 inline-flex items-center justify-center rounded-full text-[var(--sc-muted)] hover:text-[var(--sc-ink)] disabled:opacity-50"
      >
        <Paperclip size={22} aria-hidden="true" />
      </button>
    </>
  );
}
