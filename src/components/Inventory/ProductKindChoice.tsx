import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { isFabricCategory } from '../../utils/itemUnits';

/**
 * «قماش أو قطعة؟» at the top of a new product
 * (seen-live-audit-round2-2026-12-02-task.md, M2, question 1): a new shop
 * could only pick fabric units -- metre, yard, bolt -- unless it created a
 * category first. Picking the kind picks the shop's standard category for it
 * («أقمشة» or «جاهز»), and the units follow, as choosing that category does.
 */
export function ProductKindChoice({ category, onChoose }: {
  category: string;
  /** The standard category of the kind chosen. */
  onChoose: (category: 'fabric' | 'ready_made') => void;
}) {
  const { t } = useTranslation();
  const fabric = isFabricCategory(category);
  const option = (kind: 'fabric' | 'ready_made', label: string) => {
    const on = kind === 'fabric' ? fabric : !fabric;
    return (
      <button type="button" role="radio" aria-checked={on} onClick={() => onChoose(kind)}
        className={cn('h-11 flex-1 rounded-xl border-2 px-4 text-sm font-bold transition-colors',
          on ? 'border-brand bg-brand/10 text-brand' : 'border-border bg-surface text-content-muted hover:bg-surface-muted')}>
        {label}
      </button>
    );
  };
  return (
    <div role="radiogroup" aria-label={t('inventory.product_kind')} className="space-y-2">
      <p className="m-0 text-sm font-black text-content-muted">{t('inventory.product_kind')}</p>
      <div className="flex gap-2">
        {option('fabric', t('inventory.product_kind_fabric'))}
        {option('ready_made', t('inventory.product_kind_piece'))}
      </div>
    </div>
  );
}
