import { Plus, Scissors, Package } from 'lucide-react';
import { cn } from '../../lib/utils';
import { PriceDisplay } from '../PriceDisplay';
import type { InventoryItem, ProductVariant } from '../../types';
import type { TFunction, i18n } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface PosProductListProps {
  ordersModuleOn: boolean;
  setIsCustomOrderModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  tv: (key: string, defaultValue?: string | undefined) => string;
  filteredInventory: InventoryItem[];
  handleProductTileClick: (item: InventoryItem) => void;
  i18n: i18n;
  getCategoryLabel: (cat: string) => string;
  t: TFunction<"translation", undefined>;
  getItemDisplayStock: (item: InventoryItem) => number;
  itemVariants: Record<string, ProductVariant[]>;
}

export default function PosProductList({ ordersModuleOn, setIsCustomOrderModalOpen, tv, filteredInventory, handleProductTileClick, i18n, getCategoryLabel, t, getItemDisplayStock, itemVariants }: PosProductListProps) {
  return (
    <div className="flex flex-col gap-2.5 w-full">
      {ordersModuleOn && (
      <button
        onClick={() => setIsCustomOrderModalOpen(true)}
        className="flex items-center p-3 main-640:p-3.5 bg-brand/5 border border-brand/40 hover:border-brand rounded-xl transition-all duration-200 group active:scale-[0.99] cursor-pointer w-full text-start"
      >
        <div className="w-14 h-14 main-640:w-16 main-640:h-16 bg-brand/10 rounded-xl flex items-center justify-center shrink-0 overflow-hidden border border-brand/20 ms-0 me-3.5">
          <Scissors size={22} className="text-brand" />
        </div>
        <div className="flex-1 min-w-0 flex flex-col items-start text-start justify-center gap-1">
          <span className="text-sm font-bold text-brand line-clamp-1 w-full text-start">
            {tv('pos.custom_tailor')}
          </span>
        </div>
      </button>
      )}
      {filteredInventory.map(item => (
        <button
          key={item.id}
          onClick={() => handleProductTileClick(item)}
          className="flex items-center p-3 main-640:p-3.5 bg-surface border border-border/70 hover:border-brand/50 rounded-xl transition-all duration-200 group active:scale-[0.99] cursor-pointer w-full text-start"
        >
          {/* Item Image */}
          <div className="w-14 h-14 main-640:w-16 main-640:h-16 bg-surface-muted/60 rounded-xl flex items-center justify-center shrink-0 overflow-hidden border border-border/40 ms-0 me-3.5">
            {item.mainImage ? (
              <img 
                src={item.mainImage} 
                alt={item.name} 
                className="w-full h-full object-cover rounded-xl"
                referrerPolicy="no-referrer"
              />
            ) : (
              <Package size={22} className="text-content-muted group-hover:text-brand transition-colors" />
            )}
          </div>
    
          {/* Details in the Middle */}
          <div className="flex-1 min-w-0 flex flex-col items-start text-start justify-center gap-1">
            <span className="text-sm font-bold text-content line-clamp-1 w-full text-start">
              {i18n.language === 'en' && item.nameEn ? item.nameEn : item.name}
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {(item.category_key || item.category) && (
                <span className="text-sm text-content-muted bg-surface-muted px-2.5 py-0.5 rounded-full font-bold">
                  {getCategoryLabel(item.category_key || item.category)}
                </span>
              )}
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
              {(itemVariants[item.id]?.length ?? 0) > 0 && (
                <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-brand/10 text-brand">
                  {itemVariants[item.id].length} {t('inventory.variants.badge_suffix', 'سمات')}
                </span>
              )}
            </div>
          </div>
    
          {/* Price and Action button on the End/Right */}
          <div className="flex flex-col items-end justify-center shrink-0 gap-1 ms-3 me-0">
            <span className="text-brand font-black text-sm main-640:text-base">
              <PriceDisplay amount={item.pricePerUnit} />
            </span>
            <div className="px-2.5 py-1 bg-brand/10 text-brand group-hover:bg-brand group-hover:text-white rounded-lg transition-colors text-sm font-black flex items-center gap-1">
              <Plus size={12} />
              <span>{t('common.add')}</span>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
