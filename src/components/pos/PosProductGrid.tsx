import type { CSSProperties } from 'react';
import { Scissors } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { InventoryItem, ProductVariant } from '../../types';
import PosProductTile, { type PosTileSize } from './PosProductTile';

interface PosProductGridProps {
  ordersModuleOn: boolean;
  /** «طلب تفصيل جديد»: the order page (seen-order-page-no-scroll-task.md). */
  onNewOrder: () => void;
  tv: (key: string, defaultValue?: string | undefined) => string;
  filteredInventory: InventoryItem[];
  handleProductTileClick: (item: InventoryItem) => void;
  itemVariants: Record<string, ProductVariant[]>;
  getItemDisplayStock: (item: InventoryItem) => number;
  /** Q3: «عادي» 164px tiles, «صغير» 128px. */
  size?: PosTileSize;
}

/**
 * The POS products as tiles (seen-pos-product-grid-task.md): at least 164px
 * (128px «صغير»), as many as the product panel holds, 12px apart; two
 * full-width columns below a main width of 480 (round 3, T3). «تفصيل جديد»
 * first, set apart by a dashed border. auto-rows-fr: every row as tall as the
 * tallest, so every tile in the grid is as tall (PosProductTile fills its cell).
 */
export default function PosProductGrid({ ordersModuleOn, onNewOrder, tv, filteredInventory, handleProductTileClick, itemVariants, getItemDisplayStock, size = 'normal' }: PosProductGridProps) {
  return (
    <div
      style={{ '--tile': size === 'small' ? '128px' : '164px' } as CSSProperties}
      className="w-full grid auto-rows-fr gap-3 grid-cols-2 main-480:[grid-template-columns:repeat(auto-fill,minmax(var(--tile),1fr))]"
    >
      {ordersModuleOn && (
        <button
          type="button"
          data-new-order=""
          onClick={onNewOrder}
          className="flex h-full w-full flex-col overflow-hidden rounded-xl border-2 border-dashed border-brand/40 bg-brand/5 text-brand transition-colors hover:border-brand cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          <span className={cn('flex w-full items-center justify-center', size === 'small' ? 'aspect-[16/10]' : 'aspect-[4/3]')}>
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand/10"><Scissors size={24} aria-hidden="true" /></span>
          </span>
          <span className="flex flex-1 items-center justify-center p-2.5 text-center text-sm font-black main-640:p-3">{tv('pos.custom_tailor')}</span>
        </button>
      )}
      {filteredInventory.map((item) => (
        <PosProductTile
          key={item.id}
          item={item}
          stock={getItemDisplayStock(item)}
          variantsCount={itemVariants[item.id]?.length ?? 0}
          onClick={() => handleProductTileClick(item)}
          size={size}
        />
      ))}
    </div>
  );
}
