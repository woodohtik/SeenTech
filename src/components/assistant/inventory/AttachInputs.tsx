/**
 * The files behind Salem's «+» and camera (seen-salem-employee-task.md, phase 2, item 4; before it the
 * paperclip of seen-salem-actions-inventory-task.md, phase 4). Three hidden inputs the message box opens:
 *  - «ملف إكسل»: read here, in the page; the rows stay in this page's memory, and Salem gets only the summary
 *    with the first 5 rows;
 *  - «صورة» and the camera: handed to onPhoto, for the item being added -- never sent to Salem.
 */
import React, { useImperativeHandle, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../contexts/ToastContext';
import type { ChatMessage } from '../types';
import type { AttachKind } from '../Composer';
import { useInventoryActionContext } from './useInventoryActionContext';
import { useImportReasons } from './useImportReasons';
import { IMPORT_ACCEPT, importFileProblem, readSheet, rememberImportFile, summarizeImport } from './importFile';

export interface AttachInputsHandle { pick: (kind: AttachKind) => void }

export function AttachInputs({ ref, onSend, onPhoto, onBusy }: {
  ref?: React.Ref<AttachInputsHandle>;
  onSend: (summary: string, extra: Pick<ChatMessage, 'attachment'>) => boolean | void;
  onPhoto: (file: File) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const { t } = useTranslation();
  const sheetRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const ctx = useInventoryActionContext();
  const { aliases, reasons } = useImportReasons();
  const { error: toastError } = useToast();

  useImperativeHandle(ref, () => ({
    pick: (kind) => (kind === 'sheet' ? sheetRef : kind === 'photo' ? photoRef : cameraRef).current?.click(),
  }), []);

  const onSheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = importFileProblem(file);
    if (problem) { toastError(t(problem === 'size' ? 'ai.inventory.attach_too_big' : 'ai.inventory.attach_bad_type')); return; }
    onBusy?.(true);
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
      onBusy?.(false);
    }
  };

  const onImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onPhoto(file);
  };

  const hidden = { className: 'sr-only', tabIndex: -1, 'aria-hidden': true } as const;
  return (
    <>
      <input ref={sheetRef} type="file" accept={IMPORT_ACCEPT} data-attach-input="" onChange={onSheet} {...hidden} />
      <input ref={photoRef} type="file" accept="image/*" data-photo-input="" onChange={onImage} {...hidden} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" data-camera-input="" onChange={onImage} {...hidden} />
    </>
  );
}
