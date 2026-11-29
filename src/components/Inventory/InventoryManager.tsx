import { StockRollsDialog } from './StockRollsDialog';
import { PrintLabelsDialog } from './PrintLabelsDialog';
import { ConvertToRemnantDialog, remnantAgeDays } from './ConvertToRemnantDialog';
import { StatGrid } from '../ui/StatGrid';
import { VariantThumbs } from './VariantThumbs';
import { PriceDisplay } from '../PriceDisplay';
import React, { useState, useEffect, useMemo } from "react";
import { StatCard } from '../ui/StatCard';
import { PageHeader } from '../ui/PageHeader';
import { Package, Plus, Search, Filter, Trash2, Edit2, ArrowRightLeft, AlertCircle, ChevronDown, ChevronRight, Warehouse, Store, Barcode, Tag, Layers, MoreVertical, CheckCircle2, AlertTriangle, X, Shirt, Maximize2, Archive, Scale, Layout as LayoutIcon, ClipboardList, Upload, Scissors } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase/client";
import { handleFirestoreError, OperationType } from "../../lib/appErrors";
import { getCachedInventory } from "../../lib/offline/cacheSync";
import { isNetworkFailure } from "../../lib/offline/outbox";
import {
  InventoryItem,
  ProductVariant,
  Branch,
  BranchInventory,
  StockTransfer,
  StockLedger,
  PermissionKey,
} from "../../types";
import ProductImageUploader from "./ProductImageUploader";
import { usePermissions } from "../../hooks/usePermissions";
import { useStaff } from "../../contexts/StaffContext";
import { useTranslation } from "react-i18next";
import { getFriendlyErrorMessage } from "../../lib/appErrors";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "../../lib/utils";
import { IconInput } from "../ui/IconInput";
import { Pagination } from "../ui/Pagination";
import { VoiceMicButton } from "../ui/VoiceMicButton";
import { isSpeechRecognitionSupported } from "../../hooks/useSpeechRecognition";
import Branding from "../Branding";
import Select from "../ui/SmartSelect";
import { useToast } from "../../contexts/ToastContext";
import { decodeInventoryDescription } from "../../utils/b2bHelper";
import { fuzzyIncludes } from "../../utils/fuzzySearch";
import { Menu, Transition } from "@headlessui/react";
import { Fragment } from "react";
import { useRealtimeSync } from "../../hooks/useRealtimeSync";
import { useCallback } from "react";
import { useRouter, useRefreshCounter } from "../../hooks/useRouter";

import StockTransferWorkflow from "./StockTransferWorkflow";
import { InventoryAdjustment } from "./InventoryAdjustment";
import { formatSmartStockDisplay, getUnitLabel } from "../../utils/fabricUomConverter";
import { useVerticalConfig } from "../../hooks/useVerticalConfig";
import { useTenantCategoryPicker, ADD_NEW_CATEGORY_VALUE } from "../../hooks/useTenantCategoryPicker";
import { LEGACY_INVENTORY_CATEGORY_SEED } from "../../services/categoryService";
// Length items (fabric by the old category, or any length category of the shop's
// vertical -- seen-verticals-readiness-task.md Phase 1).
import { isLengthItem } from "../../utils/itemUnits";
import { listVariantsForTenant } from "../../services/variantService";
import AddItemModal from './AddItemModal';
import StockTransferModal from './StockTransferModal';
import StockAdjustmentModal from './StockAdjustmentModal';
import ManualConversionModal from './ManualConversionModal';
import ProductImportModal from './ProductImportModal';
import InventoryReports from './InventoryReports';
import EditItemModal from './EditItemModal';

interface InventoryManagerProps {
  tenantId: string;
}

const InventoryManager: React.FC<InventoryManagerProps> = ({ tenantId }) => {
  const router = useRouter();
  const refreshCounter = useRefreshCounter();
  const { t } = useTranslation();
  // Unsupported browsers render VoiceMicButton as null -- without this
  // gate, IconInput's endIcon would still count as present and show a
  // blank bordered icon box where none existed before voice input.
  const voiceSupported = isSpeechRecognitionSupported();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const { error: toastError, success: toastSuccess, warning: toastWarning, handleError } = useToast();
  const { inventoryCategories, isLegacyVertical, vertical } = useVerticalConfig();
  // خريطة category_key -> label_ar جاهزة من إعدادات النشاط، لعرض فئات
  // الأنشطة الجديدة (لا يوجد لها مفتاح ترجمة inventory.category_* أصلاً).
  const categoryLabels = useMemo(
    () => new Map(inventoryCategories.map((c) => [c.category_key, c.label_ar])),
    [inventoryCategories]
  );
  const inventoryCategorySeed = useMemo(
    () =>
      isLegacyVertical
        ? LEGACY_INVENTORY_CATEGORY_SEED
        : inventoryCategories.map((c) => ({ category_key: c.category_key, label_ar: c.label_ar, measure_kind: c.measure_kind })),
    [isLegacyVertical, inventoryCategories]
  );
  const inventoryCategoryPicker = useTenantCategoryPicker(tenantId, "inventory", inventoryCategorySeed);

  const queryClient = useQueryClient();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchStock, setBranchStock] = useState<
    Record<string, BranchInventory[]>
  >({});
  // seen-ux-fixes-batch-task.md item 10 -- itemId -> variant count, just for
  // the "X سمات" badge in the product list; getTotalStock() already sums
  // variant stock rows correctly since it reads all branch_inventory rows
  // for an item regardless of variant_id.
  const { data: tenantVariantsByItem = {} } = useQuery({
    queryKey: ["tenant-variants", tenantId],
    queryFn: () => listVariantsForTenant(tenantId),
    enabled: !!tenantId,
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isBulkDeleteConfirm, setIsBulkDeleteConfirm] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [selectedItemForAdjustment, setSelectedItemForAdjustment] = useState<{
    item: InventoryItem;
    variant?: ProductVariant;
    branch?: Branch;
  } | null>(null);
  const [showConversionModal, setShowConversionModal] = useState(false);
  const [selectedItemForConversion, setSelectedItemForConversion] = useState<{
    item: InventoryItem;
    branch?: Branch;
  } | null>(null);
  const [showProductImportModal, setShowProductImportModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "inventory" | "reports" | "transfers" | "stock_take"
  >("inventory");
  const [lowStockItems, setLowStockItems] = useState<any[]>([]);
  const [isLowStockOnly, setIsLowStockOnly] = useState(false);
  // seen-open-verticals-task.md, wave 1 (fabric stores): remnants.
  const [remnantsOnly, setRemnantsOnly] = useState(false);
  const [remnantItem, setRemnantItem] = useState<any | null>(null);
  // Labels for a product and its colours (seen-open-verticals-task.md, wave 1).
  const [labelsItem, setLabelsItem] = useState<any | null>(null);
  // A cloth's rolls (roll tracking, wave 1).
  const [rollsItem, setRollsItem] = useState<any | null>(null);

  // Fetch Master Catalog
  const mapInventoryData = useCallback((d: any) => {
    const meta = decodeInventoryDescription(d.description);
    return {
      ...d,
      nameEn: d.name_en,
      minThreshold: d.min_threshold,
      pricePerUnit: d.price_per_unit,
      wholesalePrice: d.wholesale_price == null ? 0 : Number(d.wholesale_price),
      isService: !!d.is_service,
      addsToUrgent: !!d.adds_to_urgent,
      trackRolls: !!d.track_rolls,
      costPrice: meta.costPrice || 0,
      taxType: meta.taxType || "exclusive",
      productDescription: meta.originalDescription || d.description || "",
      baseUnit: d.base_unit,
      conversionRate: d.conversion_rate,
      contentUnit: d.content_unit,
      mainImage:
        Array.isArray(d.images) && d.images.length > 0
          ? d.images[0]?.url || d.images[0]
          : undefined,
      collarType: d.collar_type,
      cuffType: d.cuff_type,
      pocketType: d.pocket_type,
      chestStyle: d.chest_style,
      showInPos: d.show_in_pos !== false,
      updatedAt: d.updated_at,
    };
  }, []);

  // Phase 3 of seen-offline-coverage-and-performance-task.md: items now
  // come from react-query. getCachedInventory is async (Dexie/IndexedDB),
  // so it can't seed a synchronous `initialData`; the effect below seeds
  // it via setQueryData as soon as that resolves, and the realtime
  // subscription below patches the same query cache directly instead of a
  // local setItems, so a single INSERT/UPDATE/DELETE payload still updates
  // the screen instantly with no extra network round trip.
  const inventoryQueryKey = ['inventory_items', tenantId, refreshCounter];
  const itemsQuery = useQuery<InventoryItem[]>({
    queryKey: inventoryQueryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inventory_items")
        .select("*")
        .eq("tenant_id", tenantId);
      if (error) throw error;
      return data.map(mapInventoryData) as InventoryItem[];
    },
    enabled: !!tenantId,
    staleTime: 30_000,
  });
  const items = itemsQuery.data ?? [];
  const loading = itemsQuery.isLoading;

  useEffect(() => {
    if (!tenantId || queryClient.getQueryData(inventoryQueryKey)) return;
    getCachedInventory(tenantId).then(cached => {
      if (cached.length && !queryClient.getQueryData(inventoryQueryKey)) {
        queryClient.setQueryData(inventoryQueryKey, cached);
      }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, refreshCounter]);

  useEffect(() => {
    if (!itemsQuery.error) return;
    if (isNetworkFailure(itemsQuery.error)) {
      if (items.length) {
        toastWarning(t('offline.showing_cached_inventory', 'يتم عرض المخزون المخزَّن من آخر اتصال، قد لا يكون محدَّثاً.'));
      }
    } else {
      handleFirestoreError(itemsQuery.error, OperationType.LIST, "inventory");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsQuery.error]);

  useRealtimeSync("inventory_items", tenantId, (payload) => {
    if (payload.eventType === "INSERT") {
      const newItem = mapInventoryData(payload.new);
      queryClient.setQueryData(inventoryQueryKey, (prev: InventoryItem[] = []) => [newItem, ...prev]);
    } else if (payload.eventType === "UPDATE") {
      const updatedItem = mapInventoryData(payload.new);
      queryClient.setQueryData(inventoryQueryKey, (prev: InventoryItem[] = []) => {
        const index = prev.findIndex((i) => i.id === updatedItem.id);
        if (index >= 0) {
          const arr = [...prev];
          arr[index] = updatedItem;
          return arr;
        }
        return [updatedItem, ...prev];
      });
    } else if (payload.eventType === "DELETE") {
      queryClient.setQueryData(inventoryQueryKey, (prev: InventoryItem[] = []) => prev.filter((i) => i.id !== payload.old.id));
    }
  });

  useEffect(() => {
    const lowStock = items.filter((item) => {
      const variants = tenantVariantsByItem[item.id];
      const totalStock =
        variants && variants.length > 0
          ? variants.reduce(
              (sum, v) => sum + Object.values(v.stockByBranch || {}).reduce((s, q) => s + q, 0),
              0
            )
          : (Object.values(branchStock).flat() as BranchInventory[])
              .filter((bi) => bi.itemId === item.id)
              .reduce((sum, bi) => sum + bi.quantity, 0);
      return totalStock <= (item.minThreshold || 0);
    });
    setLowStockItems(lowStock);
  }, [items, branchStock, tenantVariantsByItem]);

  // Fetch Branches
  useEffect(() => {
    if (!tenantId) return;

    const fetchBranches = async () => {
      const { data, error } = await supabase
        .from("branches")
        .select("*")
        .eq("tenant_id", tenantId);

      if (error) {
        handleFirestoreError(error, OperationType.LIST, "branches");
      } else {
        setBranches(data as Branch[]);
      }
    };

    fetchBranches();

    const channel = supabase
      .channel("branches-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "branches",
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          fetchBranches();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tenantId]);

  // Fetch Branch Stock
  useEffect(() => {
    if (!tenantId) return;

    const fetchBranchStock = async () => {
      const { data, error } = await supabase
        .from("branch_inventory")
        .select("*")
        .eq("tenant_id", tenantId);

      if (error) {
        handleFirestoreError(error, OperationType.LIST, "branch_inventory");
      } else {
        const stock: Record<string, BranchInventory[]> = {};
        (data as any[]).forEach((item) => {
          const mapped: BranchInventory = {
            id: item.id,
            branchId: item.branch_id,
            itemId: item.item_id,
            quantity: item.quantity,
            tenantId: item.tenant_id,
            updatedAt: item.updated_at,
          };
          if (!stock[mapped.itemId]) stock[mapped.itemId] = [];
          stock[mapped.itemId].push(mapped);
        });
        setBranchStock(stock);
      }
    };

    fetchBranchStock();

    const channel = supabase
      .channel("branch-inventory-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "branch_inventory",
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          fetchBranchStock();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tenantId, refreshCounter]);

  function getStockForBranch(itemId: string, branchId: string) {
    return (
      branchStock[itemId]?.find((s) => s.branchId === branchId)?.quantity || 0
    );
  }

  function getTotalStock(itemId: string) {
    // seen-fields-categories-referral-task.md follow-up -- once an item has
    // variants, its own non-variant branch_inventory row is dead/unreachable
    // (POS always routes to the variant picker, never the base row -- see
    // POS.tsx's getItemDisplayStock), so counting it here would silently
    // inflate the number past what's actually sellable. Mirrors POS.tsx's
    // own variant-aware stock sum instead of the flat branchStock total.
    const variants = tenantVariantsByItem[itemId];
    if (variants && variants.length > 0) {
      return variants.reduce(
        (sum, v) => sum + Object.values(v.stockByBranch || {}).reduce((s, q) => s + q, 0),
        0
      );
    }
    return branchStock[itemId]?.reduce((sum, s) => sum + s.quantity, 0) || 0;
  }

  const handleDeleteItem = (id: string) => {
    setDeleteConfirmId(id);
    setIsBulkDeleteConfirm(false);
  };

  const confirmDelete = async () => {
    try {
      if (isBulkDeleteConfirm) {
        // Phase 5 of seen-offline-coverage-and-performance-task.md: these
        // three child-table cleanups are independent of each other (none
        // reads another's result) -- only the final inventory_items delete
        // below genuinely has to wait, since it removes the parent row
        // these reference. Each result's error is checked (code review
        // finding): if any child cleanup fails, abort before deleting the
        // parent row instead of silently leaving an orphaned child row
        // pointing at an item_id/id that no longer exists.
        const childDeleteResults = await Promise.all([
          supabase.from("stock_ledger").delete().in("item_id", selectedItemIds).eq("tenant_id", tenantId),
          supabase.from("stock_transfer_items").delete().in("item_id", selectedItemIds).eq("tenant_id", tenantId),
          supabase.from("inventory_reconciliations").delete().in("item_id", selectedItemIds).eq("tenant_id", tenantId),
        ]);
        const childDeleteError = childDeleteResults.find(r => r.error)?.error;
        if (childDeleteError) throw childDeleteError;

        const { error } = await supabase
          .from("inventory_items")
          .delete()
          .in("id", selectedItemIds)
          .eq("tenant_id", tenantId);
        if (error) throw error;
        setSelectedItemIds([]);
        setIsBulkDeleteConfirm(false);
        toastSuccess(t("inventory.bulk_delete_success", "Selected items deleted successfully"));
      } else if (deleteConfirmId) {
        // Same independent-child-table cleanup as the bulk-delete branch
        // above, same error-checking before touching the parent row.
        const childDeleteResults = await Promise.all([
          supabase.from("stock_ledger").delete().eq("item_id", deleteConfirmId).eq("tenant_id", tenantId),
          supabase.from("stock_transfer_items").delete().eq("item_id", deleteConfirmId).eq("tenant_id", tenantId),
          supabase.from("inventory_reconciliations").delete().eq("item_id", deleteConfirmId).eq("tenant_id", tenantId),
        ]);
        const childDeleteError = childDeleteResults.find(r => r.error)?.error;
        if (childDeleteError) throw childDeleteError;

        const { error } = await supabase
          .from("inventory_items")
          .delete()
          .eq("id", deleteConfirmId)
          .eq("tenant_id", tenantId);
        if (error) throw error;
        setDeleteConfirmId(null);
        toastSuccess(t("common.delete_success", "Item deleted successfully"));
      }
      router.refresh();
    } catch (err: any) {
      toastError(getFriendlyErrorMessage(err));
    }
  };

  const filteredItems = useMemo(() => {
    const matchesNonSearch = (item: (typeof items)[number]) => {
      const totalStock = getTotalStock(item.id);
      const isLowStock = totalStock <= (item.minThreshold || 0);
      if (isLowStockOnly && !isLowStock) return false;
      if (remnantsOnly && !item.remnant_of) return false;
      const matchesCategory =
        selectedCategory === "all" ||
        (isLegacyVertical ? item.category : item.category_key) === selectedCategory;
      return matchesCategory;
    };

    const oldestFirst = (list: typeof items) => (remnantsOnly ? [...list].sort((x, y) => String(x.created_at).localeCompare(String(y.created_at))) : list);
    const exact = items.filter(
      (item) => matchesNonSearch(item) && item.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
    if (exact.length > 0 || !searchTerm.trim()) return oldestFirst(exact);

    // Voice search may have mis-transcribed a letter in the item name.
    return oldestFirst(items.filter((item) => matchesNonSearch(item) && fuzzyIncludes(item.name, searchTerm)));
    // getTotalStock reads branchStock via closure -- depend on branchStock
    // directly rather than the function reference, which is recreated every render.
  }, [items, branchStock, isLowStockOnly, searchTerm, selectedCategory, isLegacyVertical]);

  // Sprint 2 pagination project (seen-cto-sprint2-pagination-task.md,
  // second batch): renders filteredItems a page at a time. Deliberately
  // render-only, same as the Customers.tsx/Orders.tsx passes -- moving
  // the fuzzy-search fallback (fuzzyIncludes) server-side would need
  // pg_trgm + a new RPC (a separate, larger project); this doesn't touch
  // that search logic at all, so the typo-tolerant fallback keeps working
  // exactly as before. "Select all" below still reads filteredItems
  // directly, so it still means every matching item, not just the page.
  const INVENTORY_PAGE_SIZE = 20;
  const [inventoryPage, setInventoryPage] = useState(0);
  useEffect(() => { setInventoryPage(0); }, [searchTerm, selectedCategory, isLowStockOnly]);
  const pagedItems = useMemo(
    () => filteredItems.slice(inventoryPage * INVENTORY_PAGE_SIZE, (inventoryPage + 1) * INVENTORY_PAGE_SIZE),
    [filteredItems, inventoryPage]
  );

  return (
    <div className="p-4 main-640:p-6 space-y-4 main-640:space-y-6">
      {/* Header: the shared PageHeader, arranged by the content's width (seen-responsive-layout-task.md Phase 3). */}
      <PageHeader
        className="mb-0"
        title={t("inventory.title")}
        subtitle={t("inventory.subtitle")}
        logo={<Package className="text-brand shrink-0" size={32} aria-hidden="true" />}
      >
        <div id="tour-inventory-actions" data-tour="inventory-actions" className="flex flex-col main-640:flex-row items-stretch main-640:items-center gap-2 main-640:gap-3 w-full main-720:w-auto">
          <div className="flex flex-wrap items-center gap-2 w-full main-640:w-auto">
            {hasPermission("inventory.transfer") && (
              <button
                onClick={() => setShowTransferModal(true)}
                className="flex-1 main-640:flex-initial flex items-center justify-center gap-1.5 main-640:gap-2 bg-surface border-2 border-border px-3 main-640:px-5 py-2.5 rounded-xl main-640:rounded-2xl font-bold text-sm text-content-muted hover:border-brand/20 hover:text-brand transition-all shadow-sm"
              >
                <ArrowRightLeft size={16} className="main-640:size-[20px]" />
                <span className="whitespace-nowrap">{t("inventory.transfer_stock")}</span>
              </button>
            )}
            {hasPermission("inventory.create") && (
              <button
                onClick={() => setShowProductImportModal(true)}
                className="flex-1 main-640:flex-initial flex items-center justify-center gap-1.5 main-640:gap-2 bg-surface border-2 border-border px-3 main-640:px-5 py-2.5 rounded-xl main-640:rounded-2xl font-bold text-sm text-content-muted hover:border-brand/20 hover:text-brand transition-all shadow-sm"
                title={t("inventory.bulk_import_button_title")}
              >
                <Upload size={16} className="main-640:size-[20px]" />
                <span className="whitespace-nowrap">{t("inventory.bulk_import_button")}</span>
              </button>
            )}
          </div>
          {hasPermission("inventory.create") && (
            <button
              onClick={() => setShowAddModal(true)}
              className="w-full main-640:w-auto flex items-center justify-center gap-1.5 main-640:gap-2 bg-brand text-white px-5 main-640:px-6 py-2.5 rounded-xl main-640:rounded-2xl font-bold text-sm hover:bg-brand/90 transition-all shadow-lg shadow-brand/10"
            >
              <Plus size={16} className="main-640:size-[20px]" />
              <span className="whitespace-nowrap">{t("inventory.add_item")}</span>
            </button>
          )}
        </div>
      </PageHeader>

      {/* Tabs */}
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

      {activeTab === "inventory" && (
        <>
          {/* Stats Overview: StatCard on a StatGrid: two compact columns on a phone (seen-ui-responsive-alignment-audit-task.md, finding 07) --
              two tiny columns at 360px cut every label to "…". */}
          <StatGrid>
            {[
              { label: t("inventory.total_items"), value: items.length, icon: Layers, tone: "bg-brand/10 text-brand" },
              { label: t("inventory.warehouses"), value: branches.filter((b) => b.type === "warehouse").length, icon: Warehouse, tone: "bg-[var(--seen-success-bg)] text-success" },
              { label: t("inventory.branches"), value: branches.filter((b) => b.type === "store").length, icon: Store, tone: "bg-[var(--seen-warning-bg)] text-warning" },
              { label: t("inventory.low_stock"), value: items.filter((item) => getTotalStock(item.id) <= item.minThreshold).length, icon: AlertCircle, tone: "bg-[var(--seen-danger-bg)] text-danger" },
            ].map((stat) => (
              <StatCard
                key={stat.label}
                label={stat.label}
                value={stat.value}
                icon={<span aria-hidden="true" className={cn("flex h-12 w-12 items-center justify-center rounded-[12px]", stat.tone)}><stat.icon size={24} /></span>}
              />
            ))}
          </StatGrid>

          {/* Filters */}
          <div className="bg-surface p-3 main-640:p-4 rounded-2xl border border-border shadow-sm flex flex-col main-640:flex-row gap-3 main-640:gap-4">
            <IconInput
              type="text"
              startIcon={Search}
              endIcon={voiceSupported ? <VoiceMicButton onResult={setSearchTerm} /> : undefined}
              placeholder={t("inventory.search_placeholder")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              containerClassName="flex-1"
            />
            <div className="flex items-center gap-2 w-full main-640:min-w-[200px] main-640:w-auto">
              <Select
                value={selectedCategory}
                onChange={(val) => setSelectedCategory(val)}
                options={[
                  { value: "all", label: t("inventory.all_categories") },
                  ...inventoryCategoryPicker.options,
                ]}
                className="bg-surface-muted w-full"
              />
            </div>
          </div>

          {/* Master Catalog Table */}
          <AnimatePresence>
            {lowStockItems.length > 0 && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="mb-6 overflow-hidden"
              >
                {vertical === 'fabric_store' && (
                  <button
                    type="button"
                    aria-pressed={remnantsOnly}
                    onClick={() => setRemnantsOnly(!remnantsOnly)}
                    className={cn("min-h-11 px-4 rounded-xl border text-sm font-bold", remnantsOnly ? "bg-brand text-white border-brand" : "bg-surface text-content border-border hover:border-brand")}
                  >
                    {t("inventory.remnant.filter")}
                  </button>
                )}
                <button
                  onClick={() => setIsLowStockOnly(!isLowStockOnly)}
                  className={cn(
                    "w-full text-right p-4 flex items-center justify-between rounded-3xl border transition-all",
                    isLowStockOnly
                      ? "bg-danger border-danger/60 text-white shadow-lg shadow-danger/20"
                      : "bg-danger/5 border-danger/10 hover:bg-danger/10",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        "p-2 rounded-xl",
                        isLowStockOnly ? "bg-white/20" : "bg-danger text-white",
                      )}
                    >
                      <AlertCircle size={20} />
                    </div>
                    <div className="min-w-0">
                      <h4
                        className={cn(
                          "text-sm font-black",
                          isLowStockOnly ? "text-white" : "text-danger-strong",
                        )}
                      >
                        {isLowStockOnly
                          ? t("inventory.show_all_items")
                          : t("inventory.low_stock_alert")}
                      </h4>
                      <p
                        className={cn(
                          "text-sm font-bold",
                          isLowStockOnly ? "text-white/80" : "text-danger",
                        )}
                      >
                        {isLowStockOnly
                          ? t("inventory.showing_low_stock_only")
                          : t("inventory.low_stock_count", {
                              count: lowStockItems.length,
                            })}
                      </p>
                    </div>
                  </div>
                  <div className="hidden main-480:flex shrink-0 items-center gap-4">
                    <div className="flex -space-x-2 rtl:space-x-reverse">
                      {lowStockItems.slice(0, 3).map((item, i) => (
                        <div
                          key={i}
                          className="w-8 h-8 rounded-full bg-white border-2 border-danger/5 flex items-center justify-center text-sm font-black text-danger shadow-sm"
                        >
                          {item.name.substring(0, 1)}
                        </div>
                      ))}
                      {lowStockItems.length > 3 && (
                        <div className="w-8 h-8 rounded-full bg-[var(--seen-danger-bg)] border-2 border-danger/5 flex items-center justify-center text-sm font-black text-danger shadow-sm">
                          +{lowStockItems.length - 3}
                        </div>
                      )}
                    </div>
                    {isLowStockOnly ? (
                      <X size={20} />
                    ) : (
                      <ChevronRight size={20} className="rtl:rotate-180" />
                    )}
                  </div>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="bg-surface rounded-2xl border border-border shadow-xl overflow-hidden">
            {/* Bulk Selection Controls for Mobile */}
            <div className="main-900:hidden flex items-center justify-between p-4 bg-surface-muted/50 border-b border-border">
              <button
                type="button"
                onClick={() => {
                  if (selectedItemIds.length === filteredItems.length) {
                    setSelectedItemIds([]);
                  } else {
                    setSelectedItemIds(filteredItems.map(item => item.id));
                  }
                }}
                className="text-sm font-black text-brand bg-brand/10 hover:bg-brand/15 px-4 py-2 rounded-xl transition-all"
              >
                {selectedItemIds.length === filteredItems.length ? t("inventory.unselect_all") : t("inventory.select_all")}
              </button>
              {selectedItemIds.length > 0 && (
                <span className="text-sm font-bold text-content-muted">
                  {t("inventory.selected_items_count", { count: selectedItemIds.length })}
                </span>
              )}
            </div>

            {/* Mobile View: Cards */}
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
                        <div className="flex flex-col gap-0.5 border-l border-border/50 pl-2 main-640:pl-4 rtl:pr-2 rtl:pl-0 main-640:rtl:pr-4 rtl:border-l-0 rtl:border-r">
                          <span className="text-sm font-black text-content-muted uppercase">
                            {t("inventory.visible_in_pos")}
                          </span>
                          <span className={cn(
                            "text-sm font-black",
                            item.showInPos ? "text-success" : "text-content-muted"
                          )}>
                            {item.showInPos ? t("inventory.status_visible") : t("inventory.status_hidden")}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 shrink-0 pt-2 main-640:pt-0 border-t border-border/30 main-640:border-none">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingItem(item);
                            setShowEditModal(true);
                          }}
                          className="p-2 main-640:p-3 bg-brand/10 text-brand rounded-xl active:scale-95 transition-all"
                        >
                          <Edit2 size={16} className="main-640:size-5" />
                        </button>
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
                                {isLengthItem(item) && hasPermission("inventory.create") && (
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
                                      <span className="text-sm font-black text-content">
                                        {branch.name}
                                      </span>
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

            {/* Desktop View: Table */}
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
                    <th className="px-8 py-6 text-sm font-black text-content-muted uppercase">
                      {t("inventory.visible_in_pos")}
                    </th>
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
                            <div className="font-black text-content text-lg">
                              {item.pricePerUnit}{" "}
                              <span className="text-sm text-content-muted">
                                SAR
                              </span>
                            </div>
                          </td>
                          <td className="px-8 py-6">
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
                          </td>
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
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingItem(item);
                                setShowEditModal(true);
                              }}
                              className="p-2 hover:bg-brand/10 rounded-xl transition-all border border-transparent hover:border-brand/20 text-brand"
                              title={t("common.edit")}
                            >
                              <Edit2 size={20} />
                            </button>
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
                                    {isLengthItem(item) && hasPermission("inventory.create") && (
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
                                                      {branch.name}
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
                          )}
                        </AnimatePresence>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={inventoryPage} pageSize={INVENTORY_PAGE_SIZE} total={filteredItems.length} onPageChange={setInventoryPage} />
          </div>
        </>
      )}

      {activeTab === "transfers" && (
        <div className="bg-surface rounded-2xl border border-border shadow-sm overflow-hidden">
          <StockTransferWorkflow tenantId={tenantId} />
        </div>
      )}

      {activeTab === "reports" && (
        <InventoryReports
          tenantId={tenantId}
          items={items}
          branches={branches}
          branchStock={branchStock}
        />
      )}

      {activeTab === "stock_take" && (
        <InventoryAdjustment
          tenantId={tenantId}
          items={items}
          branches={branches}
          branchStock={branchStock}
          itemsWithVariants={Object.keys(tenantVariantsByItem)}
          onRefresh={() => router.refresh()}
        />
      )}

      {/* Modals Placeholder */}
      <AnimatePresence>
        {showAddModal && (
          <AddItemModal
            onClose={() => setShowAddModal(false)}
            tenantId={tenantId}
            branches={branches}
          />
        )}
        {rollsItem && (
          <StockRollsDialog
            item={{ id: rollsItem.id, name: rollsItem.name, pricePerUnit: Number(rollsItem.pricePerUnit) || 0 }}
            currency={t('inventory.labels.currency')}
            canEdit={hasPermission("inventory.edit")}
            onClose={() => setRollsItem(null)}
          />
        )}
        {labelsItem && (
          <PrintLabelsDialog
            item={{ id: labelsItem.id, name: labelsItem.name, pricePerUnit: Number(labelsItem.pricePerUnit) || 0, barcode: labelsItem.barcode }}
            perMeter={isLengthItem(labelsItem)}
            currency={t('inventory.labels.currency')}
            onClose={() => setLabelsItem(null)}
          />
        )}
        {remnantItem && (
          <ConvertToRemnantDialog
            item={remnantItem}
            available={getTotalStock(remnantItem.id)}
            onClose={() => setRemnantItem(null)}
            onDone={() => router.refresh()}
          />
        )}
        {showEditModal && editingItem && (
          <EditItemModal
            onClose={() => {
              setShowEditModal(false);
              setEditingItem(null);
            }}
            tenantId={tenantId}
            item={editingItem}
            branches={branches}
          />
        )}
        {showProductImportModal && (
          <ProductImportModal
            onClose={() => setShowProductImportModal(false)}
            tenantId={tenantId}
            branches={branches}
            existingItems={items}
            onImported={() => queryClient.invalidateQueries({ queryKey: inventoryQueryKey })}
          />
        )}
        {showTransferModal && (
          <StockTransferModal
            onClose={() => setShowTransferModal(false)}
            tenantId={tenantId}
            branches={branches}
            items={items}
            branchStock={branchStock}
            itemsWithVariants={Object.keys(tenantVariantsByItem)}
          />
        )}
        {showAdjustmentModal && selectedItemForAdjustment && (
          <StockAdjustmentModal
            onClose={() => {
              setShowAdjustmentModal(false);
              setSelectedItemForAdjustment(null);
            }}
            tenantId={tenantId}
            branches={branches}
            {...selectedItemForAdjustment}
          />
        )}
        {showConversionModal && selectedItemForConversion && (
          <ManualConversionModal
            onClose={() => {
              setShowConversionModal(false);
              setSelectedItemForConversion(null);
            }}
            tenantId={tenantId}
            branches={branches}
            {...selectedItemForConversion}
          />
        )}
        {(deleteConfirmId || isBulkDeleteConfirm) && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
              onClick={() => {
                setDeleteConfirmId(null);
                setIsBulkDeleteConfirm(false);
              }}
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="bg-surface w-full max-w-md rounded-3xl shadow-2xl relative z-10 overflow-hidden border border-border p-8"
            >
              <div className="flex flex-col items-center text-center space-y-6">
                <div className="p-4 bg-[var(--seen-danger-bg)] text-danger rounded-full shadow-lg shadow-danger/5">
                  <AlertTriangle size={32} />
                </div>
                <div className="space-y-2 col-span-1">
                  <h3 className="text-xl font-black text-content">
                    {isBulkDeleteConfirm ? t("inventory.confirm_delete_title") : t("inventory.confirm_delete_single_title")}
                  </h3>
                  <p className="text-sm font-bold text-content-muted leading-relaxed">
                    {isBulkDeleteConfirm
                      ? t("inventory.confirm_delete_bulk_desc")
                      : t("inventory.confirm_delete_single_desc")}
                  </p>
                </div>
                <div className="flex items-center gap-3 w-full">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmId(null);
                      setIsBulkDeleteConfirm(false);
                    }}
                    className="flex-1 py-3.5 bg-surface border-2 border-border text-content font-bold rounded-2xl hover:bg-surface-muted transition-all active:scale-[0.98]"
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={confirmDelete}
                    className="flex-1 py-3.5 bg-danger text-white font-black rounded-2xl hover:bg-danger/90 transition-all active:scale-[0.98] shadow-lg shadow-danger/10 flex items-center justify-center gap-2"
                  >
                    <Trash2 size={18} />
                    {t("inventory.yes_delete")}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Bulk Action Bar */}
      <AnimatePresence>
        {selectedItemIds.length > 0 && (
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
        )}
      </AnimatePresence>
    </div>
  );
};

export default InventoryManager;
