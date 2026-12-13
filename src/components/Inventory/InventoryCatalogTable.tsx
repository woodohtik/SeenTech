import { remnantAgeDays } from './ConvertToRemnantDialog';
import { VariantThumbs } from './VariantThumbs';
import React from "react";
import { Package, Plus, Trash2, Edit2, Tag, Layers, MoreVertical, CheckCircle2, AlertTriangle, Scale, ClipboardList, Scissors } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { cn } from "../../lib/utils";
import { Menu, Transition } from "@headlessui/react";
import { Fragment } from "react";
import { formatSmartStockDisplay } from "../../utils/fabricUomConverter";
import { isLengthItem } from "../../utils/itemUnits";
import { PriceDisplay } from "../PriceDisplay";
import InventoryBranchExpandedRow from './InventoryBranchExpandedRow';
import type { TFunction } from 'i18next';
import type { Branch, InventoryItem, ProductVariant } from '../../types';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Inventory/InventoryManager.tsx. */
interface InventoryCatalogTableProps {
  t: TFunction<"translation", undefined>;
  filteredItems: InventoryItem[];
  selectedItemIds: string[];
  setSelectedItemIds: React.Dispatch<React.SetStateAction<string[]>>;
  pagedItems: InventoryItem[];
  getTotalStock: (itemId: string) => number;
  expandedItem: string | null;
  setExpandedItem: React.Dispatch<React.SetStateAction<string | null>>;
  tenantVariantsByItem: Record<string, ProductVariant[]>;
  categoryLabels: Map<string, string>;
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

export default function InventoryCatalogTable({ t, filteredItems, selectedItemIds, setSelectedItemIds, pagedItems, getTotalStock, expandedItem, setExpandedItem, tenantVariantsByItem, categoryLabels, setEditingItem, setShowEditModal, hasPermission, setSelectedItemForAdjustment, setShowAdjustmentModal, setRollsItem, setLabelsItem, vertical, posOn = true, setRemnantItem, setSelectedItemForConversion, setShowConversionModal, handleDeleteItem, branches, getStockForBranch }: InventoryCatalogTableProps) {
  return (
    <div className="hidden main-900:block overflow-x-auto whitespace-nowrap">
      <table className="w-full text-left border-collapse min-w-max">
        <thead>
          <tr className="bg-surface-muted/50">
            <th className="px-4 py-6 w-12 text-center">
              <label className="inline-flex min-h-12 min-w-12 cursor-pointer items-center justify-center">
                <input aria-label={t('common.select')}
                  type="checkbox"
                  checked={filteredItems.length > 0 && selectedItemIds.length === filteredItems.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedItemIds(filteredItems.map(item => item.id));
                    } else {
                      setSelectedItemIds([]);
                    }
                  }}
                  className="rounded border-border text-brand focus:ring-brand w-5 h-5 cursor-pointer"
                />
              </label>
            </th>
            <th className="px-8 py-6 text-sm font-black text-content-muted uppercase">
              {t("inventory.item_name")}
            </th>
            <th className="px-8 py-6 text-sm font-black text-content-muted uppercase">
              {t("inventory.category")}
            </th>
            <th className="px-8 py-6 text-sm font-black text-content-muted uppercase">
              {t("inventory.total_stock")}
            </th>
            <th className="px-8 py-6 text-sm font-black text-content-muted uppercase">
              {t("inventory.price_per_unit")}
            </th>
            {posOn && <th className="px-8 py-6 text-sm font-black text-content-muted uppercase">
              {t("inventory.visible_in_pos")}
            </th>}
            <th className="px-8 py-6 text-sm font-black text-content-muted uppercase">
              {t("inventory.status")}
            </th>
            <th className="px-8 py-6 text-sm font-black text-content-muted uppercase text-right">
              {t("common.actions")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {pagedItems.map((item) => {
            const totalStock = getTotalStock(item.id);
            const isLow = totalStock <= item.minThreshold;
            const isExpanded = expandedItem === item.id;
    
            return (
              <React.Fragment key={item.id}>
                <tr
                  className={cn(
                    "hover:bg-surface-muted/50 transition-colors group cursor-pointer",
                    isExpanded && "bg-brand/5",
                  )}
                  onClick={() =>
                    setExpandedItem(isExpanded ? null : item.id)
                  }
                >
                  <td className="px-4 py-6 text-center w-12" onClick={(e) => e.stopPropagation()}>
                    <label className="inline-flex min-h-12 min-w-12 cursor-pointer items-center justify-center">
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
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-4">
                      <div className="p-1 bg-surface border border-border rounded-xl shadow-sm group-hover:scale-110 transition-transform w-12 h-12 flex items-center justify-center shrink-0">
                        {item.mainImage ? (
                          <img
                            src={item.mainImage}
                            alt={item.name}
                            className="w-full h-full object-cover rounded-lg"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <Package
                            className="text-content-muted"
                            size={24}
                          />
                        )}
                      </div>
                      <div>
                        <p className="font-black text-content text-lg flex items-center gap-1.5">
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
                  </td>
                  <td className="px-8 py-6">
                    <span className="px-4 py-1.5 bg-surface-muted text-content-muted rounded-full text-sm font-black uppercase">
                      {categoryLabels.get(item.category_key || "") || t(`inventory.category_${item.category}`)}
                    </span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <p className="font-black text-content text-lg">
                          {totalStock}
                        </p>
                        <p className="text-sm font-bold text-content-muted uppercase">
                          {/* `totalStock` is stored in the BASE unit, so it must be
                              labelled with the base unit. Labelling it with the large
                              unit made this line read "100 roll" directly above a
                              sub-line reading "4 roll" — a 25x contradiction. */}
                          {t(`inventory.unit_${item.baseUnit || item.unit}`)}
                        </p>
                      </div>
                      {isLengthItem(item) && item.conversionRate > 1 && (
                        <span className="text-sm text-brand font-black block mt-0.5">
                          {formatSmartStockDisplay(totalStock, item.unit, item.baseUnit || "meter", item.conversionRate, undefined, item.contentUnit)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    {/* T5 (round 2): the riyal symbol, as on every other screen -- not «SAR». */}
                    <PriceDisplay amount={item.pricePerUnit} className="font-black text-content text-lg" />
                  </td>
                  {posOn && <td className="px-8 py-6">
                    {item.showInPos ? (
                      <div className="flex items-center gap-1.5 text-success bg-[var(--seen-success-bg)] px-3 py-1 rounded-full w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse"></span>
                        <span className="text-sm font-black">{t("inventory.status_visible")}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-content-muted bg-surface-muted px-3 py-1 rounded-full w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-content-muted"></span>
                        <span className="text-sm font-black">{t("inventory.status_hidden")}</span>
                      </div>
                    )}
                  </td>}
                  <td className="px-8 py-6">
                    {isLow ? (
                      <div className="flex items-center gap-2 text-danger bg-[var(--seen-danger-bg)] px-4 py-1.5 rounded-full w-fit">
                        <AlertTriangle size={14} />
                        <span className="text-sm font-black uppercase">
                          {t("inventory.status_low")}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-success bg-[var(--seen-success-bg)] px-4 py-1.5 rounded-full w-fit">
                        <CheckCircle2 size={14} />
                        <span className="text-sm font-black uppercase">
                          {t("inventory.status_good")}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="px-8 py-6 text-right flex items-center justify-end gap-2">
                    {hasPermission("inventory.edit") && <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingItem(item);
                        setShowEditModal(true);
                      }}
                      className="p-2 hover:bg-brand/10 rounded-xl transition-all border border-transparent hover:border-brand/20 text-brand"
                      title={t("common.edit")}
                    >
                      <Edit2 size={20} />
                    </button>}
                    <Menu
                      as="div"
                      className="relative inline-block text-left"
                    >
                      <Menu.Button aria-label={t('common.actions')}
                        onClick={(e) => e.stopPropagation()}
                        className="p-2 hover:bg-surface rounded-xl transition-all border border-transparent hover:border-border hover:shadow-sm outline-none"
                      >
                        <MoreVertical
                          size={20}
                          className="text-content-muted"
                        />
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
                          className="z-[9999] w-48 mt-1 origin-top-right bg-white rounded-2xl shadow-xl ring-1 ring-black ring-opacity-5 focus:outline-none overflow-hidden"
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
                  </td>
                </tr>
    
                {/* Expanded Branch View */}
                <AnimatePresence>
                  {isExpanded && (
                    <InventoryBranchExpandedRow
                      item={item}
                      t={t}
                      branches={branches}
                      getStockForBranch={getStockForBranch}
                    />
                  )}
                </AnimatePresence>
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
