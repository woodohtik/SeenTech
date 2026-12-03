import { Warehouse, Store, Shirt } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "../../lib/utils";
import type { Branch, InventoryItem } from '../../types';
import type { TFunction } from 'i18next';
import { branchDisplayName } from '../../utils/fixedNames';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Inventory/InventoryManager.tsx. */
interface InventoryBranchExpandedRowProps {
  item: InventoryItem;
  t: TFunction<"translation", undefined>;
  branches: Branch[];
  getStockForBranch: (itemId: string, branchId: string) => number;
}

export default function InventoryBranchExpandedRow({ item, t, branches, getStockForBranch }: InventoryBranchExpandedRowProps) {
  return (
    <tr>
      <td colSpan={8} className="px-8 py-0">
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="overflow-hidden"
        >
          <div className="py-6 space-y-6">
            {/* Product Image and Main Specs */}
            <div className="flex flex-col main-720:flex-row gap-8">
              {item.mainImage && (
                <div className="w-full main-720:w-64 main-900:w-80 shrink-0">
                  <div className="aspect-square bg-surface border-2 border-border rounded-2xl overflow-hidden shadow-xl group relative">
                    <img
                      src={item.mainImage}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-brand/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </div>
              )}
    
              <div className="flex-1 space-y-8">
                {/* Style Details for Ready-made */}
                {item.category === "ready_made" &&
                  (item.collarType ||
                    item.cuffType ||
                    item.pocketType ||
                    item.chestStyle) && (
                    <div className="bg-surface border border-border rounded-2xl p-8 shadow-sm">
                      <div className="flex items-center gap-3 mb-6">
                        <div className="p-2 bg-brand/10 text-brand rounded-xl">
                          <Shirt size={20} />
                        </div>
                        <h4 className="text-sm font-black text-content uppercase">
                          {t(
                            "inventory.ready_made_specs",
                          )}
                        </h4>
                      </div>
                      <div className="grid grid-cols-2 main-900:grid-cols-4 gap-4">
                        {item.collarType && (
                          <div className="bg-surface-muted rounded-2xl p-4 flex flex-col gap-1 border border-border/50">
                            <p className="text-sm font-black text-content-muted uppercase">
                              {t(
                                "inventory.collar_type",
                              )}
                            </p>
                            <p className="text-sm font-black text-content">
                              {t(item.collarType ? `inventory.collar_${item.collarType}` : 'inventory.collar_default', item.collarType || 'Default')}
                            </p>
                          </div>
                        )}
                        {item.cuffType && (
                          <div className="bg-surface-muted rounded-2xl p-4 flex flex-col gap-1 border border-border/50">
                            <p className="text-sm font-black text-content-muted uppercase">
                              {t("inventory.cuff_type")}
                            </p>
                            <p className="text-sm font-black text-content">
                              {t(item.cuffType ? `inventory.cuff_${item.cuffType}` : 'inventory.cuff_default', item.cuffType || 'Default')}
                            </p>
                          </div>
                        )}
                        {item.pocketType && (
                          <div className="bg-surface-muted rounded-2xl p-4 flex flex-col gap-1 border border-border/50">
                            <p className="text-sm font-black text-content-muted uppercase">
                              {t(
                                "inventory.pocket_type",
                              )}
                            </p>
                            <p className="text-sm font-black text-content">
                              {t(item.pocketType ? `inventory.pocket_${item.pocketType}` : 'inventory.pocket_default', item.pocketType || 'Default')}
                            </p>
                          </div>
                        )}
                        {item.chestStyle && (
                          <div className="bg-surface-muted rounded-2xl p-4 flex flex-col gap-1 border border-border/50">
                            <p className="text-sm font-black text-content-muted uppercase">
                              {t(
                                "inventory.chest_style",
                              )}
                            </p>
                            <p className="text-sm font-black text-content">
                              {t(item.chestStyle ? `inventory.chest_${item.chestStyle}` : 'inventory.chest_default', item.chestStyle || 'Default')}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
    
                {/* Branch Summary */}
                <div className="grid grid-cols-1 main-720:grid-cols-2 main-900:grid-cols-3 gap-4">
                  {branches.map((branch) => {
                    const stock = getStockForBranch(
                      item.id,
                      branch.id,
                    );
                    return (
                      <div
                        key={branch.id}
                        className="bg-surface border border-border p-5 rounded-3xl flex items-center justify-between shadow-sm"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={cn(
                              "p-2.5 rounded-xl",
                              branch.type ===
                                "warehouse"
                                ? "bg-brand/10 text-brand"
                                : "bg-[var(--seen-warning-bg)] text-warning",
                            )}
                          >
                            {branch.type ===
                            "warehouse" ? (
                              <Warehouse size={18} />
                            ) : (
                              <Store size={18} />
                            )}
                          </div>
                          <div>
                            <p className="font-black text-content text-sm">
                              {branchDisplayName(branch.name, t)}
                            </p>
                            <p className="text-sm font-bold text-content-muted uppercase">
                              {t(
                                `inventory.type_${branch.type}`,
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-black text-content">
                            {stock}
                          </p>
                          <p className="text-sm font-bold text-content-muted uppercase">
                            {t(
                              `inventory.unit_${item.unit}`,
                            )}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </td>
    </tr>
  );
}
