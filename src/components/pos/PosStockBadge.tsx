import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { formatSmartStockDisplay } from '../../utils/fabricUomConverter';
import type { InventoryItem } from '../../types';
import { stockState, type StockKind } from './posStockState';

const TONE: Record<StockKind, string> = {
  in: 'bg-[var(--seen-success-bg)] text-success',
  low: 'bg-[var(--seen-warning-bg)] text-warning',
  out: 'bg-[var(--seen-danger-bg)] text-danger',
  service: 'bg-brand/10 text-brand',
};

/** The quantity as people read it: fabric in its own units (formatSmartStockDisplay), the rest a number. */
export function stockQuantityText(item: InventoryItem, qty: number, locale: string): string {
  if (item.baseUnit === 'meter') return formatSmartStockDisplay(qty, item.unit, item.baseUnit, item.conversionRate, locale);
  return String(Math.round(qty * 100) / 100);
}

/** What the badge says, for the badge and for the tile's accessible name. */
export function useStockLabel() {
  const { t, i18n } = useTranslation();
  return (item: InventoryItem, stock: number) => {
    const { kind, qty } = stockState(item, stock);
    if (kind === 'service') return { kind, text: t('inventory.service_badge') };
    if (kind === 'out') return { kind, text: t('pos.stock_out') };
    return { kind, text: t(kind === 'low' ? 'pos.stock_low' : 'pos.stock_in', { qty: stockQuantityText(item, qty, i18n.language) }) };
  };
}

/**
 * The stock badge of a POS product (seen-pos-product-grid-task.md): green
 * «متوفر 12», amber «باقي 4», red «نفد», or «خدمة». On the tile's picture in
 * the grid, beside the name in the list.
 */
export default function PosStockBadge({ item, stock, className }: { item: InventoryItem; stock: number; className?: string }) {
  const { kind, text } = useStockLabel()(item, stock);
  return (
    <span data-stock={kind} className={cn('inline-block max-w-full truncate rounded-full px-2 py-0.5 text-sm font-black leading-5', TONE[kind], className)}>
      {text}
    </span>
  );
}
