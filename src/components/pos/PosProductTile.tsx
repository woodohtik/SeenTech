import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn, formatCurrency } from '../../lib/utils';
import { PriceDisplay } from '../PriceDisplay';
import type { InventoryItem } from '../../types';
import PosStockBadge, { useStockLabel } from './PosStockBadge';

export type PosTileSize = 'normal' | 'small';

/** Q4: a quiet tint per category for an item without a picture, the same every time. */
// Brand and neutral only: green, amber and red are the stock badge's.
const TINTS = ['bg-brand/5', 'bg-surface-muted', 'bg-brand/10', 'bg-surface-muted/60'];
function tintFor(category: string): string {
  let h = 0;
  for (const ch of category) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/**
 * A product in the POS grid (seen-pos-product-grid-task.md, after its mockup):
 * a 4:3 picture (16:10 when «صغير») with the stock badge on it, the name on two
 * fixed lines so every tile in a row is as tall, the price at the bottom with
 * «N سمات» beside it. Sold out: faded, and a click does what it always did (Q1).
 * Seen v5.1 §4/§5/§10: no shadow, the hover is the border, rounded-xl.
 */
export default function PosProductTile({ item, stock, variantsCount, onClick, size = 'normal' }: {
  item: InventoryItem;
  stock: number;
  variantsCount: number;
  onClick: () => void;
  size?: PosTileSize;
}) {
  const { t, i18n } = useTranslation();
  const label = useStockLabel()(item, stock);
  const name = i18n.language === 'en' && item.nameEn ? item.nameEn : item.name;
  return (
    <button
      type="button"
      data-pos-tile=""
      onClick={onClick}
      aria-label={t('pos.tile_label', { name, price: formatCurrency(item.pricePerUnit), state: label.text })}
      className={cn(
        'group flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-surface text-start transition-colors cursor-pointer',
        'hover:border-brand/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2',
        label.kind === 'out' && 'opacity-55',
      )}
    >
      <div data-tile-picture="" className={cn('relative w-full shrink-0 border-b border-border/60', size === 'small' ? 'aspect-[16/10]' : 'aspect-[4/3]')}>
        {item.mainImage ? (
          <img src={item.mainImage} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
        ) : (
          <div data-no-image="" className={cn('flex h-full w-full items-center justify-center', tintFor(item.category_key || item.category || ''))}>
            <Package size={32} className="text-content-muted" aria-hidden="true" />
          </div>
        )}
        <PosStockBadge item={item} stock={stock} className="absolute top-2 start-2 max-w-[calc(100%-1rem)]" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2.5 main-640:p-3">
        <span className="line-clamp-2 min-h-[2.5rem] text-sm font-bold leading-5 text-content">{name}</span>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-1">
          <span className="text-[15px] font-black text-brand"><PriceDisplay amount={item.pricePerUnit} /></span>
          {variantsCount > 0 && (
            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-sm font-bold text-content-muted">
              {variantsCount} {t('inventory.variants.badge_suffix', 'سمات')}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
