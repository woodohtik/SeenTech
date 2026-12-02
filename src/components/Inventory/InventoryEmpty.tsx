import React from 'react';
import { Package, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * The inventory with nothing in it (seen-live-audit-round2-2026-12-02-task.md, T8):
 * it showed the table's headings only. Now a sentence and the add button --
 * the same shape as the customers' and the orders' empty states.
 */
export function InventoryEmpty({ onAdd }: { onAdd?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center" data-testid="inventory-empty">
      <Package size={44} className="text-content-muted opacity-40" aria-hidden="true" />
      <p className="m-0 text-base font-black text-content">{t('inventory.empty_title')}</p>
      <p className="m-0 max-w-sm text-sm font-bold text-content-muted">{t('inventory.empty_desc')}</p>
      {onAdd && (
        <button type="button" onClick={onAdd} className="mt-2 inline-flex h-12 items-center gap-2 rounded-2xl bg-brand px-6 font-black text-white hover:bg-brand/90">
          <Plus size={18} aria-hidden="true" />{t('inventory.add_first_product')}
        </button>
      )}
    </div>
  );
}
