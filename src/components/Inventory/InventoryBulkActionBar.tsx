import { Trash2 } from "lucide-react";
import { motion } from "motion/react";
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Inventory/InventoryManager.tsx. */
interface InventoryBulkActionBarProps {
  selectedItemIds: string[];
  t: TFunction<"translation", undefined>;
  setIsBulkDeleteConfirm: React.Dispatch<React.SetStateAction<boolean>>;
  setDeleteConfirmId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedItemIds: React.Dispatch<React.SetStateAction<string[]>>;
}

export default function InventoryBulkActionBar({ selectedItemIds, t, setIsBulkDeleteConfirm, setDeleteConfirmId, setSelectedItemIds }: InventoryBulkActionBarProps) {
  return (
    <motion.div
      initial={{ y: 100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 100, opacity: 0 }}
      className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-surface border border-border shadow-2xl rounded-3xl p-4 flex flex-col main-720:flex-row items-center justify-between gap-4 z-[80] w-[90%] max-w-xl"
    >
      <div className="flex items-center gap-3">
        <div className="bg-brand/10 text-brand px-3 py-1.5 rounded-full text-sm font-black">
          {selectedItemIds.length} {t("inventory.selected")}
        </div>
        <p className="text-sm font-bold text-content-muted">
          {t("inventory.bulk_actions")}
        </p>
      </div>
      <div className="flex items-center gap-2 w-full main-720:w-auto">
        <button
          type="button"
          onClick={() => {
            setIsBulkDeleteConfirm(true);
            setDeleteConfirmId(null);
          }}
          className="flex-1 main-720:flex-initial bg-danger hover:bg-danger/90 text-white font-black text-sm px-5 py-2.5 rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-danger/20 transition-all active:scale-95"
        >
          <Trash2 size={16} />
          {t("inventory.delete_selected")} ({selectedItemIds.length})
        </button>
        <button
          type="button"
          onClick={() => setSelectedItemIds([])}
          className="bg-surface-muted text-content font-bold text-sm px-4 py-2.5 rounded-2xl transition-all"
        >
          {t("common.cancel")}
        </button>
      </div>
    </motion.div>
  );
}
