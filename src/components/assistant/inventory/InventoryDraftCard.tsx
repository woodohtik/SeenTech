/**
 * Salem's draft of a new item (seen-salem-actions-inventory-task.md, phase 3). Nothing is saved before
 * «احفظ»; the save is the add screen's own (createInventoryItem) with the employee's session, once.
 * «عدّل» opens the add screen filled with the draft.
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PackagePlus } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { createInventoryItem } from '../../../services/inventoryCreate';
import { useToast } from '../../../contexts/ToastContext';
import AddItemModal from '../../Inventory/AddItemModal';
import type { InventoryDraft } from '../../../shared/inventoryDraft';
import type { CardOutcome } from '../types';
import { useInventoryActionContext } from './useInventoryActionContext';
import { draftToItemForm } from './draftForm';
import { ActionButton, ActionFrame, Amount, Fields, SavedLine } from './ActionFrame';
import { reportCardOutcome } from './reportOutcome';

export interface InventoryDraftCardProps {
  result: { ready?: boolean; draft?: InventoryDraft };
  outcome?: CardOutcome;
  /** Reopened from history: it may already be saved, so it cannot save again. */
  restored?: boolean;
  onOutcome: (outcome: CardOutcome) => void;
  onNavigate?: () => void;
}

export function InventoryDraftCard({ result, outcome, restored, onOutcome, onNavigate }: InventoryDraftCardProps) {
  const { t } = useTranslation();
  const ctx = useInventoryActionContext();
  const { handleError, error: toastError } = useToast();
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<null | { branches: any[] }>(null);
  const [done, setDone] = useState<CardOutcome | undefined>(undefined);
  const draft = result?.draft;
  if (!result?.ready || !draft) return null;
  const end = outcome ?? done;

  const finish = (next: CardOutcome, itemId?: string) => {
    setDone(next);
    onOutcome(next);
    reportCardOutcome({ tool: 'draftInventoryItem', status: next.status, ...(itemId ? { itemId } : {}) });
  };
  const save = async () => {
    if (saving || end) return;
    setSaving(true);
    try {
      const branches = await ctx.loadBranches();
      const form = draftToItemForm(draft, ctx.categories);
      const { item, openingSaved } = await createInventoryItem(supabase, form, { tenantId: ctx.tenantId, branches, currentStaff: ctx.currentStaff });
      if (!openingSaved) toastError(t('inventory.opening_balance_not_saved'));
      finish({ status: 'saved', note: `انحفظ: ${draft.name}` }, item?.id);
    } catch (err) {
      handleError(err, t('inventory.add_failed'));
      setSaving(false);
    }
  };
  const edit = async () => {
    try { setEditing({ branches: await ctx.loadBranches() }); } catch (err) { handleError(err, t('inventory.add_failed')); }
  };

  const unitText = (unit: string) => t(`inventory.units.${unit}`, { defaultValue: t(`units.${unit}`, unit) });
  const contentUnit = draft.contentUnit ? unitText(draft.contentUnit) : '';
  const rows: Array<[string, React.ReactNode]> = [
    [t('ai.inventory.name'), draft.name],
    [t('ai.inventory.kind'), t(`ai.inventory.kind_${draft.kind}`)],
    [t('ai.inventory.price'), draft.pricePerUnit ? <Amount value={draft.pricePerUnit} /> : null],
    [t('ai.inventory.unit'), unitText(draft.unit)],
    [t('ai.inventory.roll_content'), draft.rollContent ? `${draft.rollContent} ${contentUnit}` : null],
    [t('ai.inventory.width'), draft.fabricWidthCm ? `${draft.fabricWidthCm} cm` : null],
    [t('ai.inventory.cost'), draft.costPrice ? <Amount value={draft.costPrice} /> : null],
    [t('ai.inventory.wholesale'), draft.wholesalePrice ? <Amount value={draft.wholesalePrice} /> : null],
    [t('ai.inventory.opening'), draft.openingQuantity ? `${draft.openingQuantity} ${unitText(draft.unit)}` : null],
    [t('ai.inventory.supplier'), draft.supplierName || null],
    [t('ai.inventory.tax'), t(`ai.inventory.tax_${draft.taxType}`)],
    [t('ai.inventory.min'), draft.minThreshold ? String(draft.minThreshold) : null],
    [t('ai.inventory.sku'), draft.sku || t('ai.inventory.auto')],
    [t('ai.inventory.barcode'), draft.barcode || t('ai.inventory.auto')],
    [t('ai.inventory.description'), draft.description || null],
  ];

  return (
    <>
      <ActionFrame
        icon={<PackagePlus size={20} />}
        title={t('ai.inventory.title')}
        footer={end?.status === 'saved' ? (
          <>
            <ActionButton primary disabled>{t('ai.inventory.save')}</ActionButton>
            <SavedLine text={t('ai.inventory.saved')} onNavigate={onNavigate} />
          </>
        ) : end?.status === 'cancelled' ? (
          <span className="px-2 text-[var(--sc-muted,var(--content-muted))]" role="status">{t('ai.inventory.cancelled')}</span>
        ) : restored ? (
          <span className="px-2 text-sm text-[var(--sc-muted,var(--content-muted))]">{t('ai.inventory.old_draft')}</span>
        ) : (
          <>
            <ActionButton primary onClick={save} disabled={saving} aria-busy={saving}>{saving ? t('ai.inventory.saving') : t('ai.inventory.save')}</ActionButton>
            <ActionButton onClick={edit} disabled={saving}>{t('ai.inventory.edit')}</ActionButton>
            <ActionButton onClick={() => finish({ status: 'cancelled', note: `ألغى الموظف المسودة: ${draft.name}` })} disabled={saving} className="ms-auto">
              {t('ai.inventory.cancel')}
            </ActionButton>
          </>
        )}
      >
        <Fields rows={rows.filter(([, v]) => v !== null && v !== '')} />
      </ActionFrame>
      {editing && (
        <AddItemModal
          tenantId={ctx.tenantId}
          branches={editing.branches}
          initialForm={draftToItemForm(draft, ctx.categories)}
          onSaved={(item: any) => finish({ status: 'saved', note: `انحفظ بعد التعديل: ${draft.name}` }, item?.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
