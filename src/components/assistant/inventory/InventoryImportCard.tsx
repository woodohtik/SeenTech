/**
 * Salem's import card (seen-salem-actions-inventory-task.md, phase 3): the attached file's rows, read in
 * this page with Salem's column choices applied. «أضف N صنف» saves the valid rows with the import
 * screen's own writeProductImportRows, with the employee's session, once.
 */
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileSpreadsheet } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { writeProductImportRows, type ProductImportRow } from '../../../utils/productImport';
import { useImportReasons } from './useImportReasons';
import { useToast } from '../../../contexts/ToastContext';
import type { CardOutcome } from '../types';
import { useInventoryActionContext } from './useInventoryActionContext';
import { importFileFor, planImportRows, type ImportContext, type ImportPlan } from './importFile';
import { ActionButton, ActionFrame, Amount, SavedLine } from './ActionFrame';
import { reportCardOutcome } from './reportOutcome';

const SHOWN_ROWS = 20;

export interface InventoryImportCardProps {
  result: Partial<ImportPlan> & { ready?: boolean; fileId?: string };
  outcome?: CardOutcome;
  onOutcome: (outcome: CardOutcome) => void;
  onNavigate?: () => void;
}

export function InventoryImportCard({ result, outcome, onOutcome, onNavigate }: InventoryImportCardProps) {
  const { t } = useTranslation();
  const ctx = useInventoryActionContext();
  const { handleError, error: toastError } = useToast();
  const { aliases, reasons } = useImportReasons();
  const file = importFileFor(result?.fileId);
  const [rows, setRows] = useState<ProductImportRow[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<CardOutcome | undefined>(undefined);
  const end = outcome ?? done;

  const plan: ImportPlan = { columnOverrides: result?.columnOverrides || {}, defaults: result?.defaults || {}, skipInvalid: result?.skipInvalid !== false };
  const planKey = JSON.stringify(plan);
  useEffect(() => {
    if (!file || end) return;
    let live = true;
    ctx.loadTaken().then((taken) => {
      const importCtx: ImportContext = { aliases, categoryOptions: ctx.categoryOptions, existingSkus: taken.skus, existingBarcodes: taken.barcodes, reasons };
      if (live) setRows(planImportRows(file.sheet, plan, importCtx));
    }).catch((err) => handleError(err, t('inventory.bulk_import_failed')));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the plan is compared by its JSON
  }, [file, planKey, ctx.categoryOptions.length, Boolean(end)]);

  if (!result?.ready) return null;
  const valid = (rows || []).filter((r) => r.status === 'valid');
  const skipped = (rows || []).filter((r) => r.status !== 'valid');

  const add = async () => {
    if (saving || end || valid.length === 0) return;
    setSaving(true);
    try {
      const branches = await ctx.loadBranches();
      const res = await writeProductImportRows(supabase, valid, branches, ctx.tenantId, t('inventory.bulk_import_row_invalid'));
      if (res.branchInventoryError) toastError(t('ai.inventory.branch_stock_failed'));
      const next: CardOutcome = {
        status: 'saved',
        note: `انضاف ${res.succeeded} صنف من الملف${res.failures.length ? `، وما انضاف ${res.failures.length}` : ''}`,
        count: res.succeeded,
        failures: res.failures.map((f) => ({ rowNumber: f.rowNumber, name: f.name, reason: f.reason })),
      };
      setDone(next);
      onOutcome(next);
      reportCardOutcome({ tool: 'draftInventoryImport', status: 'saved', count: res.succeeded, failed: res.failures.length });
    } catch (err) {
      handleError(err, t('inventory.bulk_import_failed'));
      setSaving(false);
    }
  };
  const cancel = () => {
    const next: CardOutcome = { status: 'cancelled', note: 'ألغى الموظف استيراد الملف' };
    setDone(next);
    onOutcome(next);
    reportCardOutcome({ tool: 'draftInventoryImport', status: 'cancelled' });
  };

  const muted = 'text-[var(--sc-muted,var(--content-muted))]';
  const failures = end?.failures || [];
  return (
    <ActionFrame
      icon={<FileSpreadsheet size={20} />}
      title={file ? `${t('ai.inventory.import_title')}: ${file.name}` : t('ai.inventory.import_title')}
      footer={end?.status === 'saved' ? (
        <SavedLine text={t('ai.inventory.import_added', { count: end.count ?? 0 })} onNavigate={onNavigate} />
      ) : end?.status === 'cancelled' ? (
        <span className={`px-2 ${muted}`} role="status">{t('ai.inventory.cancelled')}</span>
      ) : !file ? (
        <span className={`px-2 text-sm ${muted}`}>{t('ai.inventory.reattach')}</span>
      ) : rows && (
        <>
          {valid.length > 0 && (
            <ActionButton primary onClick={add} disabled={saving} aria-busy={saving}>
              {saving ? t('ai.inventory.saving') : t('ai.inventory.import_add', { count: valid.length })}
            </ActionButton>
          )}
          <ActionButton onClick={cancel} disabled={saving} className="ms-auto">{t('ai.inventory.cancel')}</ActionButton>
        </>
      )}
    >
      {end?.status === 'saved' ? (
        failures.length > 0 && (
          <div className="px-4 py-2">
            <p className={`m-0 text-sm ${muted}`}>{t('ai.inventory.import_failed_rows')}</p>
            <ul className="m-0 ps-5 text-sm">
              {failures.map((f) => <li key={f.rowNumber}>{t('ai.inventory.import_row')} {f.rowNumber}: {f.name} ({f.reason})</li>)}
            </ul>
          </div>
        )
      ) : file && rows && !end && (
        <div className="px-4 py-2 flex flex-col gap-2">
          <p className="m-0 text-sm">
            {t('ai.inventory.import_valid')}: <b>{valid.length}</b>
            {skipped.length > 0 && <> · {t('ai.inventory.import_skipped')}: <b>{skipped.length}</b></>}
          </p>
          {valid.length === 0 && <p className={`m-0 text-sm ${muted}`}>{t('ai.inventory.import_none')}</p>}
          {valid.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  {valid.slice(0, SHOWN_ROWS).map((r) => (
                    <tr key={r.rowNumber} className="border-t border-[var(--sc-line,var(--surface-muted))] first:border-t-0">
                      <td className="py-1 pe-3">{r.resolved!.name}</td>
                      <td className="py-1 text-end"><Amount value={r.resolved!.price} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {valid.length > SHOWN_ROWS && <p className={`m-0 mt-1 text-sm ${muted}`}>{t('ai.inventory.import_more', { count: valid.length - SHOWN_ROWS })}</p>}
            </div>
          )}
          {skipped.length > 0 && (
            <ul className={`m-0 ps-5 text-sm ${muted}`}>
              {skipped.slice(0, 5).map((r) => <li key={r.rowNumber}>{t('ai.inventory.import_row')} {r.rowNumber}{r.name ? ` (${r.name})` : ''}: {r.reason}</li>)}
            </ul>
          )}
        </div>
      )}
    </ActionFrame>
  );
}
