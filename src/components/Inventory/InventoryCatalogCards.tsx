import { remnantAgeDays } from './ConvertToRemnantDialog';
import { VariantThumbs } from './VariantThumbs';
import { PriceDisplay } from '../PriceDisplay';
import { Package, Plus, Trash2, Edit2, ChevronDown, Warehouse, Store, Tag, Layers, MoreVertical, CheckCircle2, AlertTriangle, Scale, ClipboardList, Scissors } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "../../lib/utils";
import { Menu, Transition } from "@headlessui/react";
import { Fragment } from "react";
import { formatSmartStockDisplay } from "../../utils/fabricUomConverter";
import { isLengthItem } from "../../utils/itemUnits";
import type { Branch, InventoryItem, ProductVariant } from '../../types';
import type { TFunction } from 'i18next';
import { branchDisplayName } from '../../utils/fixedNames';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Inventory/InventoryManager.tsx. */
interface InventoryCatalogCardsProps {
  pagedItems: InventoryItem[];
  getTotalStock: (itemId: string) => number;
  expandedItem: string | null;
  setExpandedItem: React.Dispatch<React.SetStateAction<string | null>>;
  t: TFunction<"translation", undefined>;
  selectedItemIds: string[];
  setSelectedItemIds: React.Dispatch<React.SetStateAction<string[]>>;
  tenantVariantsByItem: Record<string, ProductVariant[]>;
  setEditingItem: React.Dispatch<React.SetStateAction<InventoryItem | null>>;
  setShowEditModal: React.Dispatch<React.SetStateAction<boolean>>;
  hasPermission: (key: "dashboard.view" | "sales.view" | "orders.view" | "customers.view" | "inventory.view" | "suppliers.manage" | "reports.view" | "settings.view" | "orders.create" | "orders.view_details" | "orders.update_status" | "orders.edit" | "orders.delete" | "invoices.view" | "payments.collect" | "payments.view_prices" | "action.refund" | "action.discount" | "shifts.manage" | "inventory.manage" | "inventory.create" | "inventory.edit" | "inventory.delete" | "inventory.reconcile" | "inventory.transfer" | "customers.create" | "customers.edit" | "customers.delete" | "customers.view_measurements" | "dashboard.revenue" | "dashboard.orders" | "dashboard.inventory" | "dashboard.customers" | "reports.financial" | "reports.tax" | "reports.export" | "settings.edit" | "settings.manage" | "settings.billing" | "settings.tax" | "settings.whatsapp" | "settings.notifications" | "staff.view" | "staff.create" | "staff.edit" | "staff.delete" | "staff.manage" | "staff.permissions" | "branches.view" | "branches.manage" | "system.delete") => boolean;
  setSelectedItemForAdjustment: React.Dispatch<React.SetStateAction<{ item: InventoryItem; variant?: ProductVariant | undefined; branch?: Branch | undefined; } | null>>;
  setShowAdjustmentModal: React.Dispatch<React.SetStateAction<boolean>>;
  setRollsItem: React.Dispatch<any>;
  setLabelsItem: React.Dispatch<any>;
  vertical: string; posOn?: boolean; /** «الظهور في POS» shows only with the selling screen on (seen-full-live-test-2026-12-13-task.md, ت13). */
  setRemnantItem: React.Dispatch<any>;
  setSelectedItemForConversion: React.Dispatch<React.SetStateAction<{ item: InventoryItem; branch?: Branch | undefined; } | null>>;
  setShowConversionModal: React.Dispatch<React.SetStateAction<boolean>>;
  handleDeleteItem: (id: string) => void;
  branches: Branch[];
  getStockForBranch: (itemId: string, branchId: string) => number;
}

export default function InventoryCatalogCards({ pagedItems, getTotalStock, expandedItem, setExpandedItem, t, selectedItemIds, setSelectedItemIds, tenantVariantsByItem, setEditingItem, setShowEditModal, hasPermission, setSelectedItemForAdjustment, setShowAdjustmentModal, setRollsItem, setLabelsItem, vertical, posOn = true, setRemnantItem, setSelectedItemForConversion, setShowConversionModal, handleDeleteItem, branches, getStockForBranch }: InventoryCatalogCardsProps) {
  return (
    <div className="main-900:hidden divide-y divide-border">
      {pagedItems.map((item) => {
        const totalStock = getTotalStock(item.id);
        const isLow = totalStock <= item.minThreshold;
        const isExpanded = expandedItem === item.id;
    
        return (
          <div key={item.id} className="p-4 space-y-4">
            <div
              className="flex items-center justify-between cursor-pointer"
              onClick={() =>
                setExpandedItem(isExpanded ? null : item.id)
              }
            >
              <div className="flex items-center gap-3">
                {/* A 48px target: the whole box toggles the checkbox (seen-responsive-layout-task.md Phase 5). */}
                <label onClick={(e) => e.stopPropagation()} className="flex items-center justify-center min-w-12 min-h-12 -m-3.5 p-3.5 cursor-pointer">
                  <input aria-label={t('common.select')}
                    type="checkbox"
                    checked={selectedItemIds.includes(item.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedItemIds([...selectedItemIds, item.id]);
                      } else {
                        setSelectedItemIds(selectedItemIds.filter(id => id !== item.id));
                      }
                    }}
                    className="rounded border-border text-brand focus:ring-brand w-5 h-5 cursor-pointer"
                  />
                </label>
                <div className="p-1 bg-surface border border-border rounded-xl w-14 h-14 flex items-center justify-center shrink-0 shadow-sm">
                  {item.mainImage ? (
                    <img
                      src={item.mainImage}
                      alt={item.name}
                      className="w-full h-full object-cover rounded-lg"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Package className="text-content-muted" size={24} />
                  )}
                </div>
                <div>
                  <p className="font-black text-content flex items-center gap-1.5">
                    {item.name}
                    {(tenantVariantsByItem[item.id]?.length ?? 0) > 0 && (
                      <span className="text-sm font-bold px-1.5 py-0.5 rounded-full bg-brand/10 text-brand">
                        {tenantVariantsByItem[item.id].length} {t("inventory.variants.badge_suffix", "سمات")}
                      </span>
                    )}
                    <VariantThumbs variants={tenantVariantsByItem[item.id]} />{item.remnant_of && <span className="text-sm font-bold px-1.5 py-0.5 rounded-full bg-surface-muted text-content-muted">{t("inventory.remnant.age", { days: remnantAgeDays(item.created_at) })}</span>}
                  </p>
                  <p className="text-sm font-bold text-content-muted uppercase">
                    SKU: {item.sku || "N/A"}
                  </p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                {isLow ? (
                  <span className="bg-[var(--seen-danger-bg)] text-danger p-1.5 rounded-full">
                    <AlertTriangle size={14} />
                  </span>
                ) : (
                  <span className="bg-[var(--seen-success-bg)] text-success p-1.5 rounded-full">
                    <CheckCircle2 size={14} />
                  </span>
                )}
                <ChevronDown
                  size={16}
                  className={cn(
                    "text-content-muted transition-transform",
                    isExpanded && "rotate-180",
                  )}
                />
              </div>
            </div>
    
            <div className="flex flex-col main-640:flex-row main-640:items-center justify-between bg-surface-muted/50 p-3 rounded-2xl gap-3">
              <div className="grid grid-cols-3 gap-2 main-640:flex main-640:gap-4 flex-1">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-black text-content-muted uppercase">
                    {t("inventory.total_stock")}
                  </span>
                  <p className="text-sm font-black text-content">
                    {totalStock} {t(`inventory.unit_${item.baseUnit || item.unit}`)}
                  </p>
                  {isLengthItem(item) && item.conversionRate > 1 && (
                    <span className="text-sm text-brand font-black block mt-0.5">
                      {formatSmartStockDisplay(totalStock, item.unit, item.baseUnit || "meter", item.conversionRate, undefined, item.contentUnit)}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-0.5 border-l border-border/50 pl-2 main-640:pl-4 rtl:pr-2 rtl:pl-0 main-640:rtl:pr-4 rtl:border-l-0 rtl:border-r">
                  <span className="text-sm font-black text-content-muted uppercase">
                    {t("inventory.price_per_unit")}
                  </span>
                  {/* The riyal as everywhere else, not "SAR" (seen-merchant-trial-test-2026-11-26.md, phase 4). */}
                  <p className="text-sm font-black text-content">
                    <PriceDisplay amount={Number(item.pricePerUnit) || 0} />
                  </p>
                </div>
                {posOn && <div className="flex flex-col gap-0.5 border-l border-border/50 pl-2 main-640:pl-4 rtl:pr-2 rtl:pl-0 main-640:rtl:pr-4 rtl:border-l-0 rtl:border-r">
                  <span className="text-sm font-black text-content-muted uppercase">
                    {t("inventory.visible_in_pos")}
                  </span>
                  <span className={cn(
                    "text-sm font-black",
                    item.showInPos ? "text-success" : "text-content-muted"
                  )}>
                    {item.showInPos ? t("inventory.status_visible") : t("inventory.status_hidden")}
                  </span>
                </div>}
              </div>
              <div className="flex items-center justify-end gap-2 shrink-0 pt-2 main-640:pt-0 border-t border-border/30 main-640:border-none">
                {hasPermission("inventory.edit") && <button aria-label={t('common.edit')}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingItem(item);
                    setShowEditModal(true);
                  }}
                  className="p-2 main-640:p-3 bg-brand/10 text-brand rounded-xl active:scale-95 transition-all"
                >
                  <Edit2 size={16} className="main-640:size-5" />
                </button>}
                <Menu
                  as="div"
                  className="relative inline-block text-left"
                >
                  <Menu.Button aria-label={t('common.actions')}
                    onClick={(e) => e.stopPropagation()}
                    className="p-2 main-640:p-3 bg-surface border border-border rounded-xl text-content-muted active:scale-95 transition-all outline-none"
                  >
                    <MoreVertical size={16} className="main-640:size-5" />
                  </Menu.Button>
                  <Transition
                    as={Fragment}
                    enter="transition ease-out duration-100"
                    enterFrom="transform opacity-0 scale-95"
                    enterTo="transform opacity-100 scale-100"
                    leave="transition ease-in duration-75"
                    leaveFrom="transform opacity-100 scale-100"
                    leaveTo="transform opacity-0 scale-95"
                  >
                    <Menu.Items
                      anchor="bottom end"
                      className="z-[9999] w-48 mt-2 origin-top-right bg-white rounded-2xl shadow-xl ring-1 ring-black ring-opacity-5 focus:outline-none overflow-hidden"
                    >
                      <div className="p-2">
                        {hasPermission("inventory.create") && (
                          <Menu.Item>
                            {({ active }) => (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedItemForAdjustment({ item });
                                  setShowAdjustmentModal(true);
                                }}
                                className={cn(
                                  active ? "bg-[var(--seen-success-bg)] text-success" : "text-success",
                                  "flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold",
                                )}
                              >
                                <Plus size={16} />
                                {t("inventory.stock_in")}
                              </button>
                            )}
                          </Menu.Item>
                        )}
                        {(item as any).track_rolls && (
                          <Menu.Item>
                            {({ active }) => (
                              <button
                                onClick={(e) => { e.stopPropagation(); setRollsItem(item); }}
                                className={cn(active ? "bg-surface-muted text-content" : "text-content", "flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold")}
                              >
                                <Layers size={16} />
                                {t("inventory.rolls.menu")}
                              </button>
                            )}
                          </Menu.Item>
                        )}
                        {!(item as any).is_service && (
                          <Menu.Item>
                            {({ active }) => (
                              <button
                                onClick={(e) => { e.stopPropagation(); setLabelsItem(item); }}
                                className={cn(active ? "bg-surface-muted text-content" : "text-content", "flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold")}
                              >
                                <Tag size={16} />
                                {t("inventory.labels.menu")}
                              </button>
                            )}
                          </Menu.Item>
                        )}
                        {vertical === 'fabric_store' && isLengthItem(item) && !item.remnant_of && hasPermission("inventory.create") && (
                          <Menu.Item>
                            {({ active }) => (
                              <button
                                onClick={(e) => { e.stopPropagation(); setRemnantItem(item); }}
                                className={cn(active ? "bg-surface-muted text-content" : "text-content", "flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold")}
                              >
                                <Scissors size={16} />
                                {t("inventory.remnant.menu")}
                              </button>
                            )}
                          </Menu.Item>
                        )}
                        {isLengthItem(item) && hasPermission("inventory.edit") && (
                          <Menu.Item>
                            {({ active }) => (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedItemForConversion({ item });
                                  setShowConversionModal(true);
                                }}
                                className={cn(
                                  active ? "bg-[var(--seen-warning-bg)] text-warning" : "text-warning",
                                  "flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold",
                                )}
                              >
                                <Scale size={16} />
                                {t("inventory.manual_convert_action", "فك وتحويل يدوي")}
                              </button>
                            )}
                          </Menu.Item>
                        )}
                        {hasPermission("inventory.reconcile") && (
                          <Menu.Item>
                            {({ active }) => (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedItemForAdjustment({ item });
                                  setShowAdjustmentModal(true);
                                }}
                                className={cn(
                                  active ? "bg-brand/10 text-brand" : "text-brand",
                                  "flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold",
                                )}
                              >
                                <ClipboardList size={16} />
                                {t("inventory.adjust")}
                              </button>
                            )}
                          </Menu.Item>
                        )}
                        {hasPermission("inventory.delete") && (
                          <Menu.Item>
                            {({ active }) => (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteItem(item.id);
                                }}
                                className={cn(
                                  active
                                    ? "bg-[var(--seen-danger-bg)] text-danger"
                                    : "text-danger",
                                  "flex w-full items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold",
                                )}
                              >
                                <Trash2 size={16} />
                                {t("common.delete")}
                              </button>
                            )}
                          </Menu.Item>
                        )}
                      </div>
                    </Menu.Items>
                  </Transition>
                </Menu>
              </div>
            </div>
    
            {/* Mobile Expanded View */}
            <AnimatePresence>
              {isExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden bg-brand/5 -mx-4 px-4 py-4 space-y-4"
                >
                  {item.category === "ready_made" &&
                    (item.collarType ||
                      item.cuffType ||
                      item.pocketType ||
                      item.chestStyle) && (
                      <div className="grid grid-cols-2 gap-2">
                        {item.collarType && (
                          <div className="bg-white border border-border p-3 rounded-xl">
                            <p className="text-sm font-black text-content-muted uppercase">
                              {t("inventory.collar_type")}
                            </p>
                            <p className="text-sm font-black text-content">
                              {t(item.collarType ? `inventory.collar_${item.collarType}` : 'inventory.collar_default', item.collarType || 'Default')}
                            </p>
                          </div>
                        )}
                        {item.cuffType && (
                          <div className="bg-white border border-border p-3 rounded-xl">
                            <p className="text-sm font-black text-content-muted uppercase">
                              {t("inventory.cuff_type")}
                            </p>
                            <p className="text-sm font-black text-content">
                              {item.cuffType}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
    
                  <div className="space-y-2">
                    <p className="text-sm font-black text-content-muted uppercase px-1">
                      {t("inventory.branch_distribution")}
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {branches.map((branch) => {
                        const stock = getStockForBranch(
                          item.id,
                          branch.id,
                        );
                        return (
                          <div
                            key={branch.id}
                            className="bg-white border border-border p-3 rounded-xl flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2">
                              <div
                                className={cn(
                                  "p-1.5 rounded-lg",
                                  branch.type === "warehouse"
                                    ? "bg-brand/10 text-brand"
                                    : "bg-[var(--seen-warning-bg)] text-warning",
                                )}
                              >
                                {branch.type === "warehouse" ? (
                                  <Warehouse size={14} />
                                ) : (
                                  <Store size={14} />
                                )}
                              </div>
                              <span className="text-sm font-black text-content">{branchDisplayName(branch.name, t)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-black text-content">
                                {stock}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
