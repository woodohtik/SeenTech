/**
 * The attached file's rows, read in this page with Salem's column choices applied -- moved from the import
 * card (seen-salem-chat-buttons-task.md, phase 2: «افصل منطق الحفظ من شكله»). The words in Salem's bubble and
 * the buttons under it both need them: one reading per file and plan (a module cache), not two.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProductImportRow } from '../../../utils/productImport';
import { useToast } from '../../../contexts/ToastContext';
import { useImportReasons } from './useImportReasons';
import { useInventoryActionContext } from './useInventoryActionContext';
import { importFileFor, planImportRows, type ImportContext, type ImportPlan } from './importFile';

const readings = new Map<string, Promise<ProductImportRow[]>>();

export type ImportResult = Partial<ImportPlan> & { ready?: boolean; fileId?: string };

export const planOf = (result: ImportResult): ImportPlan => ({
  columnOverrides: result?.columnOverrides || {}, defaults: result?.defaults || {}, skipInvalid: result?.skipInvalid !== false,
});

export function useImportRows(result: ImportResult | undefined) {
  const { t } = useTranslation();
  const ctx = useInventoryActionContext();
  const { handleError } = useToast();
  const { aliases, reasons } = useImportReasons();
  const file = importFileFor(result?.fileId);
  const plan = planOf(result || {});
  const key = `${result?.fileId}|${JSON.stringify(plan)}|${ctx.categoryOptions.length}`;
  const [rows, setRows] = useState<ProductImportRow[] | null>(null);

  useEffect(() => {
    if (!file || !result?.ready) return;
    let live = true;
    let reading = readings.get(key);
    if (!reading) {
      reading = ctx.loadTaken().then((taken) => {
        const importCtx: ImportContext = { aliases, categoryOptions: ctx.categoryOptions, existingSkus: taken.skus, existingBarcodes: taken.barcodes, reasons };
        return planImportRows(file.sheet, plan, importCtx);
      });
      readings.set(key, reading);
      reading.catch(() => readings.delete(key));
    }
    reading.then((r) => { if (live) setRows(r); }).catch((err) => handleError(err, t('inventory.bulk_import_failed')));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the plan is in the key
  }, [file, key, result?.ready]);

  return { file, rows };
}
