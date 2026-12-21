import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';

export type InventoryTab = 'inventory' | 'transfers' | 'reports' | 'stock_take';

/**
 * The tabs over «المخزون» (moved out of InventoryManager.tsx, seen-mobile-first-task.md). On the phone they
 * show only away from the list: there ⋯ opens the others (InventoryMobile).
 */
export function InventoryTabs({ activeTab, setActiveTab }: { activeTab: InventoryTab; setActiveTab: (tab: InventoryTab) => void }) {
  const { t } = useTranslation();
  return (
  <div id="tour-inventory-tabs" data-tour="inventory-tabs" className="flex items-center gap-1 main-640:gap-4 bg-surface p-1.5 rounded-2xl border border-border w-full main-640:w-fit overflow-x-auto scrollbar-none">
    <button
      onClick={() => setActiveTab("inventory")}
      className={cn(
        "px-4 main-640:px-6 py-2 main-640:py-2.5 rounded-xl font-bold transition-all whitespace-nowrap text-sm flex-1 main-640:flex-none text-center",
        activeTab === "inventory"
          ? "bg-brand text-white shadow-lg shadow-brand/10"
          : "text-content-muted hover:bg-surface-muted",
      )}
    >
      {t("inventory.stock_list")}
    </button>
    <button
      onClick={() => setActiveTab("transfers")}
      className={cn(
        "px-4 main-640:px-6 py-2 main-640:py-2.5 rounded-xl font-bold transition-all whitespace-nowrap text-sm flex-1 main-640:flex-none text-center",
        activeTab === "transfers"
          ? "bg-brand text-white shadow-lg shadow-brand/10"
          : "text-content-muted hover:bg-surface-muted",
      )}
    >
      {t("inventory.transfers")}
    </button>
    <button
      onClick={() => setActiveTab("reports")}
      className={cn(
        "px-4 main-640:px-6 py-2 main-640:py-2.5 rounded-xl font-bold transition-all whitespace-nowrap text-sm flex-1 main-640:flex-none text-center",
        activeTab === "reports"
          ? "bg-brand text-white shadow-lg shadow-brand/10"
          : "text-content-muted hover:bg-surface-muted",
      )}
    >
      {t("inventory.reports")}
    </button>
    <button
      onClick={() => setActiveTab("stock_take")}
      className={cn(
        "px-4 main-640:px-6 py-2 main-640:py-2.5 rounded-xl font-bold transition-all whitespace-nowrap text-sm flex-1 main-640:flex-none text-center flex items-center justify-center gap-1.5",
        activeTab === "stock_take"
          ? "bg-brand text-white shadow-lg shadow-brand/10"
          : "text-content-muted hover:bg-surface-muted",
      )}
    >
      <span>{t("inventory.stock_take", "جرد المخزون")}</span>
    </button>
  </div>
  );
}
