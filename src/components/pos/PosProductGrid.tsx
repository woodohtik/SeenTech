import { Scissors, Package } from 'lucide-react';
import { cn } from '../../lib/utils';
import { PriceDisplay } from '../PriceDisplay';
import type { InventoryItem, ProductVariant } from '../../types';
import type { TFunction, i18n } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface PosProductGridProps {
  ordersModuleOn: boolean;
  setIsCustomOrderModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  tv: (key: string, defaultValue?: string | undefined) => string;
  filteredInventory: InventoryItem[];
  handleProductTileClick: (item: InventoryItem) => void;
  i18n: i18n;
  itemVariants: Record<string, ProductVariant[]>;
  t: TFunction<"translation", undefined>;
  getItemDisplayStock: (item: InventoryItem) => number;
}

export default function PosProductGrid({ ordersModuleOn, setIsCustomOrderModalOpen, tv, filteredInventory, handleProductTileClick, i18n, itemVariants, t, getItemDisplayStock }: PosProductGridProps) {
  return (
    // Two full-width columns on a phone; from 480 as many 88px columns as fit (round 3, T3).
    <div className="w-full grid gap-2 grid-cols-2 main-480:[grid-template-columns:repeat(auto-fill,minmax(88px,1fr))]">
      {ordersModuleOn && (
      <button
        onClick={() => setIsCustomOrderModalOpen(true)}
        className="flex flex-col items-center p-2.5 main-640:p-3.5 bg-brand/5 border border-brand/40 hover:border-brand rounded-xl transition-all duration-200 group active:scale-95 cursor-pointer text-center w-full"
      >
        <div className="w-full aspect-square bg-brand/10 rounded-xl flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform overflow-hidden border border-brand/20">
          <Scissors size={26} className="text-brand" />
        </div>
        <span className="text-sm font-bold text-brand text-center line-clamp-2 min-h-[2.25rem] mb-1 w-full flex items-center justify-center">
          {tv('pos.custom_tailor')}
        </span>
      </button>
      )}
      {filteredInventory.map(item => (
        <button
          key={item.id}
          onClick={() => handleProductTileClick(item)}
          className="flex flex-col items-center p-2.5 main-640:p-3.5 bg-surface border border-border/70 hover:border-brand/50 rounded-xl transition-all duration-200 group active:scale-95 cursor-pointer text-center w-full"
        >
          <div className="w-full aspect-square bg-surface-muted/60 rounded-xl flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform overflow-hidden border border-border/40">
            {item.mainImage ? (
              <img
                src={item.mainImage}
                alt={item.name}
                className="w-full h-full object-cover rounded-xl"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="p-3 bg-surface rounded-full shadow-inner">
                <Package size={26} className="text-content-muted group-hover:text-brand transition-colors" />
              </div>
            )}
          </div>
          <span className="text-sm font-bold text-content text-center line-clamp-2 min-h-[2.25rem] mb-1 w-full">
            {i18n.language === 'en' && item.nameEn ? item.nameEn : item.name}
            {(itemVariants[item.id]?.length ?? 0) > 0 && (
              <span className="block text-sm font-bold text-brand mt-0.5">
                {itemVariants[item.id].length} {t('inventory.variants.badge_suffix', 'سمات')}
              </span>
            )}
          </span>
          <div className="flex flex-col items-center justify-center gap-0.5 mb-1 w-full">
            <span className="text-brand font-black text-sm main-640:text-base"><PriceDisplay amount={item.pricePerUnit} /></span>
            {(item as any).is_service ? (
              <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-brand/10 text-brand">{t('inventory.service_badge')}</span>
            ) : (
            <span className={cn(
              "text-sm font-bold px-2 py-0.5 rounded-full",
              getItemDisplayStock(item) <= 0
                ? "bg-[var(--seen-danger-bg)] text-danger"
                : "bg-[var(--seen-success-bg)] text-success"
            )}>
              {t('inventory.available')}: {getItemDisplayStock(item)}
            </span>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}
