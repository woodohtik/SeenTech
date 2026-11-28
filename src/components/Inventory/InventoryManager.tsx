import { StockRollsDialog } from './StockRollsDialog';
import { PrintLabelsDialog } from './PrintLabelsDialog';
import { ConvertToRemnantDialog, remnantAgeDays } from './ConvertToRemnantDialog';
import { StatGrid } from '../ui/StatGrid';
import { useDialogBehavior } from '../ui/DialogFrame';
import { VariantThumbs } from './VariantThumbs';
import { VariantOpeningBalance, variantOpeningQuantities, type VariantOpeningState } from './VariantOpeningBalance';
import { priceOverrideFor } from '../../utils/variantRows';
import { generateInternalBarcode } from '../../lib/barcode';
import { PriceDisplay } from '../PriceDisplay';
import { openingBaseQuantity } from '../../utils/openingBalance';
import React, { useState, useEffect, useMemo, useRef } from "react";
import { StatCard } from '../ui/StatCard';
import { PageHeader } from '../ui/PageHeader';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import * as XLSX from "xlsx";
import {
  Package,
  Plus,
  Search,
  Filter,
  Trash2,
  Edit2,
  ArrowRightLeft,
  History,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Warehouse,
  Store,
  Barcode,
  Tag,
  TrendingUp,
  Layers,
  MoreVertical,
  Download,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  Shirt,
  Maximize2,
  Archive,
  Scale,
  Layout as LayoutIcon,
  ClipboardList,
  Upload,
  Scissors,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase/client";
import { handleFirestoreError, OperationType } from "../../lib/appErrors";
import { getCachedInventory } from "../../lib/offline/cacheSync";
import { isNetworkFailure } from "../../lib/offline/outbox";
import { useAuth } from "../../contexts/AuthContext";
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
import { localeOf, useDirection } from "../../lib/direction";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "../../lib/utils";
import { ResponsiveTable } from "../ui/ResponsiveTable";
import { IconInput } from "../ui/IconInput";
import { Pagination } from "../ui/Pagination";
import { VoiceMicButton } from "../ui/VoiceMicButton";
import { isSpeechRecognitionSupported } from "../../hooks/useSpeechRecognition";
import Branding from "../Branding";
import Select, { SmartSelect } from "../ui/SmartSelect";
import { useToast } from "../../contexts/ToastContext";
import { decodeInventoryDescription, encodeInventoryDescription } from "../../utils/b2bHelper";
import { fuzzyIncludes } from "../../utils/fuzzySearch";
import { adjustStock } from "../../services/inventoryService";
import { Menu, Transition } from "@headlessui/react";
import { Fragment } from "react";
import { useRealtimeSync } from "../../hooks/useRealtimeSync";
import { useCallback } from "react";
import { useRouter, useRefreshCounter } from "../../hooks/useRouter";

import StockTransferWorkflow from "./StockTransferWorkflow";
import { InventoryAdjustment } from "./InventoryAdjustment";
import { ContentUnit, contentToMeters, formatSmartStockDisplay, getUnitLabel, safeRound } from "../../utils/fabricUomConverter";
import { useVerticalConfig } from "../../hooks/useVerticalConfig";
import { mapCategoryKeyToLegacyCategory } from "../../services/verticalService";
import {
  PRODUCT_IMPORT_COLUMN_FIELDS,
  ProductImportField,
  mapProductImportHeaders,
  parseProductImportRows,
  writeProductImportRows,
} from "../../utils/productImport";
import { useTenantCategoryPicker, ADD_NEW_CATEGORY_VALUE } from "../../hooks/useTenantCategoryPicker";
import { LEGACY_INVENTORY_CATEGORY_SEED } from "../../services/categoryService";
import ProductFormFields, { isFabricCategory, needsRollContent, resolveUnitColumns, unitFieldsFromItem } from "./ProductFormFields";
// Length items (fabric by the old category, or any length category of the shop's
// vertical -- seen-verticals-readiness-task.md Phase 1).
import { isLengthItem } from "../../utils/itemUnits";
import ProductVariantsSection from "./ProductVariantsSection";
import { listVariantsForTenant, listVariants, createVariant } from "../../services/variantService";
import VariantAttributeBuilder, { type GeneratedRow } from "./VariantAttributeBuilder";

const generateSKU = (name?: string) => {
  const random = Math.floor(10000000 + Math.random() * 90000000);
  return random.toString();
};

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

const AddItemModal = ({ onClose, tenantId, branches }: any) => {
  const router = useRouter();
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { currentStaff } = useStaff();
  const { error: toastError, success: toastSuccess, handleError } = useToast();
  const { inventoryCategories, isLegacyVertical, vertical } = useVerticalConfig();
  const categorySeed = useMemo(
    () =>
      isLegacyVertical
        ? LEGACY_INVENTORY_CATEGORY_SEED
        : inventoryCategories.map((c: any) => ({ category_key: c.category_key, label_ar: c.label_ar, measure_kind: c.measure_kind })),
    [isLegacyVertical, inventoryCategories]
  );
  const categoryPicker = useTenantCategoryPicker(tenantId, "inventory", categorySeed);
  const [suppliersList, setSuppliersList] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  // seen-ux-fixes-batch-task.md item 10 -- "متقدم" shows the attribute
  // builder right in this same modal (draft mode: rows just sit in
  // `pendingVariantRows`, no DB call yet -- inventory_variants.item_id is a
  // FK that doesn't exist until the insert below succeeds). handleAdd
  // persists them immediately after creating the base item, in the same
  // submit the merchant already triggered, so there is no separate
  // "save product, then go find Edit" step.
  const [productMode, setProductMode] = useState<"simple" | "advanced">("simple");
  const [pendingVariantRows, setPendingVariantRows] = useState<GeneratedRow[]>([]);
  // seen-product-variants-barcode-po-price-task.md, phase 3: how the opening
  // balance goes on the variants -- the same for each (default) or shared.
  const [variantOpening, setVariantOpening] = useState<VariantOpeningState>({ mode: 'same', pinned: {} });
  const isAddItem = true;
  const [formData, setFormData] = useState({
    name: "",
    category: "fabric",
    unit: "roll",
    conversionRate: 1,
    rollContent: 0,
    contentUnit: "yard" as ContentUnit,
    fabricWidthCm: 0,
    minThreshold: 10,
    pricePerUnit: 0,
    costPrice: 0,
    wholesalePrice: 0,
    isService: false,
    addsToUrgent: false,
    trackRolls: false,
    description: "",
    sku: "",
    barcode: "",
    collarType: "",
    cuffType: "",
    pocketType: "",
    chestStyle: "",
    taxType: "exclusive" as "inclusive" | "exclusive" | "exempt",
    mainImage: "",
    showInPos: true,
    supplierId: "",
    openingBalance: 0,
  });

  useEffect(() => {
    const fetchSuppliers = async () => {
      const { data } = await supabase
        .from("suppliers")
        .select("id, name")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });
      if (data) {
        setSuppliersList(data);
      }
    };
    fetchSuppliers();
  }, [tenantId]);

  useEffect(() => {
    const fetchTenantTaxSettings = async () => {
      if (!tenantId) return;
      try {
        let { data, error } = await supabase
          .from("tenants")
          .select("vat_number, tax_settings")
          .eq("id", tenantId)
          .maybeSingle();

        if (error || !data) {
          const retry = await supabase
            .from("tenants")
            .select("vat_number")
            .eq("id", tenantId)
            .maybeSingle();
          if (retry.data && !retry.error) {
            data = retry.data as any;
            error = null;
          }
        }

        if (data && !error) {
          const hasVat = Boolean(data.vat_number && data.vat_number.trim().length > 0);
          let rawTax = (data as any).tax_settings as any;
          if (!rawTax) {
            try {
              const fallback = localStorage.getItem(`tenant_tax_settings_${tenantId}`);
              if (fallback) {
                rawTax = JSON.parse(fallback);
              }
            } catch (e) {
              console.error('Failed to parse fallback tax settings:', e);
            }
          }
          const tailoringTaxType = rawTax?.tailoringTaxType || (hasVat ? 'inclusive' : 'exclusive');
          if (tailoringTaxType === 'inclusive' || tailoringTaxType === 'exclusive' || tailoringTaxType === 'exempt') {
            setFormData((prev) => ({
              ...prev,
              taxType: tailoringTaxType
            }));
          }
        }
      } catch (err) {
        console.error("Error fetching tenant tax settings in AddItemModal:", err);
      }
    };
    fetchTenantTaxSettings();
  }, [tenantId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const missing: string[] = [];
    const errors: Record<string, boolean> = {};
    if (!formData.name.trim()) {
      errors.name = true;
      missing.push(t("inventory.item_name"));
    }
    if (!formData.pricePerUnit || formData.pricePerUnit <= 0) {
      errors.pricePerUnit = true;
      missing.push(t("inventory.selling_price_label"));
    }
    if (!formData.costPrice || formData.costPrice <= 0) {
      errors.costPrice = true;
      missing.push(t("inventory.cost_price_label"));
    }
    if (needsRollContent(formData) && !(Number(formData.rollContent) > 0)) {
      errors.rollContent = true;
      missing.push(t("inventory.roll_content"));
    }
    setFieldErrors(errors);
    if (missing.length > 0) {
      toastError(t("inventory.missing_fields_prompt", { fields: missing.join(t("common.list_separator")) }));
      setTimeout(() => {
        const errorTarget = document.querySelector(".ring-danger, [aria-invalid='true']");
        errorTarget?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 50);
      return;
    }

    let variantRowsToSave = pendingVariantRows;
    if (productMode === "advanced") {
      if (variantRowsToSave.length === 0) {
        toastError(t("inventory.variants.at_least_one_required", "أضف سمة واحدة على الأقل، أو بدّل لمنتج بسيط"));
        return;
      }
      // A row's SKU is optional, same as the base item's own -- fill any
      // blank one with a random fallback instead of blocking the whole
      // submit (VariantAttributeBuilder already does this on its own "تم"
      // button, but a merchant can reach this submit without ever clicking
      // that, e.g. by clearing a field after confirming).
      if (variantRowsToSave.some((r) => !r.sku.trim())) {
        const used = new Set(variantRowsToSave.map((r) => r.sku.trim()).filter(Boolean));
        variantRowsToSave = variantRowsToSave.map((r) => {
          if (r.sku.trim()) return r;
          let candidate = Math.floor(10000000 + Math.random() * 90000000).toString();
          while (used.has(candidate)) candidate = Math.floor(10000000 + Math.random() * 90000000).toString();
          used.add(candidate);
          return { ...r, sku: candidate };
        });
      }
      const rowSkus = variantRowsToSave.map((r) => r.sku.trim());
      if (new Set(rowSkus).size !== rowSkus.length) {
        toastError(t("inventory.variants.duplicate_sku", "لا يمكن تكرار نفس رمز SKU لأكثر من سمة"));
        return;
      }
    }

    setSubmitting(true);
    try {
      // seen-fields-categories-referral-task.md #3 -- الرصيد الافتتاحي حُذف
      // من نموذج الإضافة؛ كل منتج جديد يُنشأ برصيد صفر، والرصيد الحقيقي
      // يُدخَل لاحقاً من أمر الشراء (addNewItemInline أدناه، أو شاشة
      // المخزون للتعديل اليدوي).
      const defaultQty = 0;
      const sanitizedSku = formData.sku ? formData.sku.replace(/\D/g, '') : generateSKU();
      const itemData: any = {
        name: formData.name,
        // category (enum قديم) يجب أن تبقى دومًا قيمة صالحة له حتى لأنشطة
        // جديدة لا وجود لفئتها هناك؛ category_key هو المصدر الفعلي الجديد.
        category: mapCategoryKeyToLegacyCategory(formData.category),
        category_key: formData.category,
        unit: formData.unit,
        ...resolveUnitColumns(formData),
        fabric_width_cm: isFabricCategory(formData.category) && formData.fabricWidthCm > 0 ? formData.fabricWidthCm : null,
        min_threshold: formData.minThreshold,
        price_per_unit: formData.pricePerUnit,
        // A fabric store's wholesale price; none = NULL (seen-open-verticals-task.md, wave 1).
        wholesale_price: Number((formData as any).wholesalePrice) > 0 ? Number((formData as any).wholesalePrice) : null,
        is_service: !!(formData as any).isService,
        adds_to_urgent: !!(formData as any).isService && !!(formData as any).addsToUrgent,
        track_rolls: !(formData as any).isService && !!(formData as any).trackRolls,
        description: encodeInventoryDescription(formData.costPrice, formData.taxType, formData.description),
        sku: sanitizedSku,
        // An EAN-13 the shop does not use yet (lib/barcode.ts), not ten random digits.
        barcode: formData.barcode?.trim() || await generateInternalBarcode(),
        quantity: defaultQty,
        images: formData.mainImage ? [{ url: formData.mainImage }] : [],
        collar_type:
          formData.category === "ready_made" ? formData.collarType : undefined,
        cuff_type:
          formData.category === "ready_made" ? formData.cuffType : undefined,
        pocket_type:
          formData.category === "ready_made" ? formData.pocketType : undefined,
        chest_style:
          formData.category === "ready_made" ? formData.chestStyle : undefined,
        show_in_pos: formData.showInPos,
        supplier_id: formData.supplierId || null,
        opening_balance: defaultQty,
        tenant_id: tenantId,
        updated_at: new Date().toISOString(),
      };

      const { data: item, error: itemError } = await supabase
        .from("inventory_items")
        .insert(itemData)
        .select()
        .single();
      if (itemError) throw itemError;

      const mainBranch = branches.find((b: any) => b.is_main) || branches[0];
      const branchInventoryInserts = branches.map((branch: Branch) => {
        const initialQty =
          branch.id === mainBranch?.id ? defaultQty : 0;
        return {
          branch_id: branch.id,
          item_id: item.id,
          quantity: initialQty,
          tenant_id: tenantId,
          updated_at: new Date().toISOString(),
        };
      });

      const { error: branchError } = await supabase
        .from("branch_inventory")
        .insert(branchInventoryInserts);
      if (branchError) throw branchError;

      // Log initial stock addition if any
      if (defaultQty > 0 && mainBranch) {
        await supabase.from("stock_ledger").insert({
          item_id: item.id,
          branch_id: mainBranch.id,
          type: "addition",
          previous_quantity: 0,
          new_quantity: defaultQty,
          change: defaultQty,
          staff_id: currentStaff?.id || "",
          staff_name: currentStaff?.name || "Staff",
          tenant_id: tenantId,
          created_at: new Date().toISOString(),
        });
      }

      // The opening quantity, as a stock movement "opening balance" (once per
      // item). A product with variants gets it per variant, below, after the
      // variants exist -- not on the product, where the POS could not sell it.
      const openingQty = openingBaseQuantity(Number(formData.openingBalance) || 0, formData as any);
      const openingOnVariants = productMode === "advanced" && variantRowsToSave.length > 0;
      if (openingQty > 0 && mainBranch && !openingOnVariants) {
        const { error: openingError } = await supabase.rpc('record_opening_balance', {
          p_item_id: item.id, p_branch_id: mainBranch.id, p_quantity: openingQty,
        });
        if (openingError) toastError(t('inventory.opening_balance_not_saved'));
      }

      router.refresh();

      if (productMode === "advanced" && variantRowsToSave.length > 0) {
        let savedCount = 0;
        const openingEach = variantOpeningQuantities(
          variantRowsToSave, Number(formData.openingBalance) || 0, !["meter", "yard"].includes(formData.unit), variantOpening,
        );
        // In order: the product, then each variant, then that variant's opening balance.
        for (const [index, row] of variantRowsToSave.entries()) {
          try {
            const variant = await createVariant({
              tenantId,
              itemId: item.id,
              name: row.name,
              options: row.options,
              sku: row.sku.trim(),
              // Every variant gets its own barcode, generated (no field for it).
              barcode: await generateInternalBarcode(),
              priceAdjustment: 0,
              priceOverride: priceOverrideFor(row, Number(formData.pricePerUnit) || 0),
              imageUrl: row.imageUrl || undefined,
              branches,
            });
            savedCount += 1;
            const qty = openingBaseQuantity(openingEach[index] || 0, formData as any);
            if (qty > 0 && mainBranch) {
              const { error: openingError } = await supabase.rpc('record_opening_balance', {
                p_item_id: item.id, p_branch_id: mainBranch.id, p_quantity: qty, p_variant_id: variant.id,
              });
              if (openingError) toastError(t('inventory.variant_opening.not_saved', { name: row.name }));
            }
          } catch (variantError) {
            handleError(variantError, t("inventory.variants.bulk_add_partial_failure", "تمت إضافة المنتج، لكن تعذّرت إضافة بعض السمات"));
          }
        }
        if (savedCount > 0) {
          toastSuccess(
            t("inventory.add_success_with_variants", {
              count: savedCount,
              defaultValue: `تمت إضافة المنتج و${savedCount} سمة بنجاح`,
            })
          );
        }
      } else {
        toastSuccess(t("inventory.add_success", "Product added successfully"));
      }

      onClose();
    } catch (error) {
      setSubmitting(false);
      handleError(error as any, t("inventory.add_failed", "Failed to add product"));
    }
  };

  // seen-ui-responsive-alignment-audit-task.md, finding 03: a real dialog (focus, Esc, role).
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(dialogRef, onClose);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 main-640:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-md"
        onClick={onClose}
      />
      <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="dialog-title-1-702"
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-3xl rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[95vh] main-640:max-h-[90vh]"
      >
        <div className="p-4 main-640:p-8 border-b border-border flex justify-between items-center bg-surface-muted/50">
          <div className="flex items-center gap-2 main-640:gap-4">
            <div className="p-2.5 main-640:p-4 bg-brand text-white rounded-xl main-640:rounded-2xl shadow-lg shadow-brand/10 shrink-0">
              <Plus size={20} className="main-640:size-6" />
            </div>
            <div>
              <h2 id="dialog-title-1-702" className="text-lg main-640:text-2xl font-black text-content">
                {t("inventory.add_item")}
              </h2>
              <p className="text-sm text-content-muted font-bold uppercase">
                {t("inventory.master_catalog")}
              </p>
            </div>
          </div>
          <button aria-label={t('common.close')}
            onClick={onClose}
            className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm min-w-11 min-h-11 inline-flex items-center justify-center"
          >
            <X size={20} className="text-content-muted main-640:size-6" />
          </button>
        </div>

        <form onSubmit={handleAdd} dir={dir} className="p-4 main-640:p-8 space-y-4 main-640:space-y-8 overflow-y-auto text-right">
          <div className="flex justify-center">
            <div className="flex items-center gap-2 bg-surface-muted p-1 rounded-2xl border border-border w-full main-640:w-auto">
              <button
                type="button"
                onClick={() => setProductMode("simple")}
                className={cn(
                  "flex-1 main-640:flex-initial px-5 py-2.5 rounded-xl text-sm font-black transition-all",
                  productMode === "simple" ? "bg-brand text-white shadow-sm" : "text-content-muted hover:text-content"
                )}
              >
                {t("inventory.variants.simple_product_tab", "منتج بسيط")}
              </button>
              <button
                type="button"
                onClick={() => setProductMode("advanced")}
                className={cn(
                  "flex-1 main-640:flex-initial px-5 py-2.5 rounded-xl text-sm font-black transition-all",
                  productMode === "advanced" ? "bg-brand text-white shadow-sm" : "text-content-muted hover:text-content"
                )}
              >
                {t("inventory.variants.advanced_product_tab", "منتج متقدم (له سمات)")}
              </button>
            </div>
          </div>

          <ProductFormFields
            showWholesalePrice={vertical === 'fabric_store'}
            showServiceToggle={vertical !== 'mens_tailoring'}
            showRollTracking={vertical === 'fabric_store'}
            idPrefix="add-item"
            tenantId={tenantId}
            formData={formData}
            setFormData={setFormData}
            fieldErrors={fieldErrors}
            setFieldErrors={setFieldErrors}
            categoryPicker={categoryPicker}
            suppliersList={suppliersList}
            handleError={handleError}
            // seen-merchant-trial-test-2026-11-26.md, phase 3 item 1: stock on hand today.
            showOpeningBalance
            applyCategoryUnitDefaults
            openingBalanceExtra={productMode === "advanced" && pendingVariantRows.length > 0 ? (
              <VariantOpeningBalance
                rows={pendingVariantRows}
                total={Number(formData.openingBalance) || 0}
                wholeUnits={!["meter", "yard"].includes(formData.unit)}
                unitLabel={t(`inventory.units.${formData.unit}`, formData.unit)}
                value={variantOpening}
                onChange={setVariantOpening}
              />
            ) : null}
          />

          {productMode === "advanced" && (
            <VariantAttributeBuilder
              baseSku={formData.sku}
              basePrice={Number(formData.pricePerUnit) || 0}
              tenantId={tenantId}
              hasOpeningBalance={(Number(formData.openingBalance) || 0) > 0}
              onCancel={() => {
                setProductMode("simple");
                setPendingVariantRows([]);
              }}
              onRowsChange={setPendingVariantRows}
            />
          )}

          <button
            type="submit"
            disabled={submitting}
            className={cn(
              "w-full text-white py-4 rounded-2xl font-black text-lg shadow-xl transition-all mt-4 flex items-center justify-center gap-2",
              submitting ? "bg-brand/50 cursor-not-allowed shadow-none" : "bg-brand shadow-brand/10 hover:bg-brand/90 active:scale-[0.98]"
            )}
          >
            {submitting ? (
              <>
                <svg className="animate-spin h-5 w-5 text-current" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>{t("inventory.saving_loading")}</span>
              </>
            ) : (
              t("inventory.save_item")
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const StockTransferModal = ({
  onClose,
  tenantId,
  branches,
  items,
  branchStock,
  itemsWithVariants = [],
}: any) => {
  // seen-ux-fixes-batch-task.md item 10 -- stock transfer isn't variant-aware
  // yet (deferred to a later phase); excluding these items here is safer
  // than letting a transfer silently move the wrong (or no) stock row.
  const transferableItems = (items as InventoryItem[]).filter((it) => !itemsWithVariants.includes(it.id));
  const router = useRouter();
  const { t } = useTranslation();
  const { error: toastError, success: toastSuccess, handleError } = useToast();
  const { user: currentAuthUser } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    fromBranchId: "",
    toBranchId: "",
    items: [{ itemId: "", quantity: 0 }],
  });

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (!formData.fromBranchId) {
        toastError(t("inventory.select_from_branch_error"));
        setSubmitting(false);
        return;
      }
      if (!formData.toBranchId) {
        toastError(t("inventory.select_to_branch_error"));
        setSubmitting(false);
        return;
      }
      if (formData.fromBranchId === formData.toBranchId) {
        toastError(t("inventory.same_branch_error"));
        setSubmitting(false);
        return;
      }

      const validItems = formData.items.filter((i) => i.itemId && i.quantity > 0);
      if (validItems.length === 0) {
        toastError(t("inventory.transfer_at_least_one_item"));
        setSubmitting(false);
        return;
      }

      // Check available quantity in source branch for each item
      for (const i of validItems) {
        const itemObj = items.find((it: any) => it.id === i.itemId);
        const available = branchStock[i.itemId]?.find((s: any) => s.branchId === formData.fromBranchId)?.quantity || 0;
        if (i.quantity > available) {
          toastError(`${t("inventory.insufficient_stock_for")} ${itemObj?.name || ""}. ${t("inventory.available")}: ${available}`);
          setSubmitting(false);
          return;
        }
      }

      const transferPayload = {
        from_branch_id: formData.fromBranchId,
        to_branch_id: formData.toBranchId,
        status: "pending",
        requested_by: currentAuthUser?.id || null,
        requested_by_name: currentAuthUser?.user_metadata?.full_name || "Staff",
        tenant_id: tenantId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { data: insertRes, error: insertErr } = await supabase
        .from("stock_transfers")
        .insert(transferPayload)
        .select()
        .single();

      if (insertErr) throw insertErr;

      const newTransferId = insertRes.id;

      const itemPayloads = validItems.map((i) => {
        const item = items.find((it: any) => it.id === i.itemId);
        return {
          tenant_id: tenantId,
          transfer_id: newTransferId,
          item_id: i.itemId,
          item_name: item?.name || "",
          requested_quantity: i.quantity,
        };
      });

      const { error: itemsErr } = await supabase
        .from("stock_transfer_items")
        .insert(itemPayloads);

      if (itemsErr) throw itemsErr;

      toastSuccess(t("inventory.transfer_created_success"));
      onClose();
      router.refresh();
    } catch (error) {
      handleError(error as any, t("inventory.transfer_create_failed"));
    } finally {
      setSubmitting(false);
    }
  };

  // seen-ui-responsive-alignment-audit-task.md, finding 03: a real dialog (focus, Esc, role).
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(dialogRef, onClose);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 main-640:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-md"
        onClick={onClose}
      />
      <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="dialog-title-2-702"
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-2xl rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col"
      >
        <div className="p-4 main-640:p-8 border-b border-border flex justify-between items-center bg-surface-muted/50">
          <div className="flex items-center gap-4">
            <div className="p-4 bg-brand text-white rounded-2xl shadow-lg shadow-brand/10">
              <ArrowRightLeft size={24} className="text-white" />
            </div>
            <div>
              <h2 id="dialog-title-2-702" className="text-2xl font-black text-content">
                {t("inventory.transfer_stock")}
              </h2>
              <p className="text-sm text-content-muted font-bold uppercase">
                {t("inventory.transfer_workflow")}
              </p>
            </div>
          </div>
          <button aria-label={t('common.close')}
            onClick={onClose}
            className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm min-w-11 min-h-11 inline-flex items-center justify-center"
          >
            <X size={24} className="text-content-muted" />
          </button>
        </div>

        <form onSubmit={handleCreateTransfer} className="p-4 main-640:p-8 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-black text-content-muted uppercase ml-1">
                {t("inventory.from_location")}
              </label>
              <SmartSelect
                disabled={submitting}
                value={formData.fromBranchId}
                onChange={(val) =>
                  setFormData({ ...formData, fromBranchId: val })
                }
                options={[
                  { value: "", label: t("common.select") },
                  ...branches.map((b: Branch) => ({
                    value: b.id,
                    label: `${b.name} (${t(`inventory.type_${b.type}`)})`,
                  })),
                ]}
                className=""
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-content-muted uppercase ml-1">
                {t("inventory.to_location")}
              </label>
              <SmartSelect
                disabled={submitting}
                value={formData.toBranchId}
                onChange={(val) =>
                  setFormData({ ...formData, toBranchId: val })
                }
                options={[
                  { value: "", label: t("common.select") },
                  ...branches.map((b: Branch) => ({
                    value: b.id,
                    label: `${b.name} (${t(`inventory.type_${b.type}`)})`,
                  })),
                ]}
                className=""
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-content uppercase">
                {t("inventory.transfer_items")}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setFormData({
                    ...formData,
                    items: [...formData.items, { itemId: "", quantity: 0 }],
                  })
                }
                className="text-sm font-black text-brand hover:text-brand/80 uppercase"
              >
                + {t("inventory.add_item")}
              </button>
            </div>

             {formData.items.map((item, idx) => (
              <div
                key={idx}
                className="p-4 bg-surface-muted rounded-2xl grid grid-cols-1 main-640:grid-cols-12 gap-4 main-640:items-end"
              >
                <div className="main-640:col-span-9 space-y-1">
                  <label className="text-sm font-black text-content-muted uppercase">
                    {t("inventory.item")}
                  </label>
                  <SmartSelect
                    disabled={submitting}
                    value={item.itemId}
                    onChange={(val) => {
                      const newItems = [...formData.items];
                      newItems[idx].itemId = val;
                      setFormData({ ...formData, items: newItems });
                    }}
                    options={[
                      { value: "", label: t("common.select") },
                      ...transferableItems.map((it: InventoryItem) => {
                        const available = formData.fromBranchId
                          ? (branchStock[it.id]?.find((s: any) => s.branchId === formData.fromBranchId)?.quantity || 0)
                          : null;
                        const labelText = available !== null
                          ? `${it.name} (${t("inventory.available_qty")}: ${available})`
                          : it.name;
                        return {
                          value: it.id,
                          label: labelText,
                        };
                      }),
                    ]}
                    className=""
                  />
                  {itemsWithVariants.length > 0 && (
                    <p className="text-sm text-content-muted mt-1">
                      {t(
                        "inventory.variants.transfer_not_supported",
                        "المنتجات ذات السمات غير مدعومة بعد في التحويل بين الفروع -- عدّل مخزونها يدوياً من شاشة المخزون."
                      )}
                    </p>
                  )}
                </div>
                <div className="main-640:col-span-2 space-y-1">
                  <label htmlFor={`transfer-qty-${idx}`} className="text-sm font-black text-content-muted uppercase">
                    {t("inventory.qty")}
                  </label>
                  <input
                    id={`transfer-qty-${idx}`}
                    type="number"
                    required
                    value={item.quantity === 0 ? "" : item.quantity}
                    placeholder="0"
                    onChange={(e) => {
                      const newItems = [...formData.items];
                      newItems[idx].quantity = e.target.value === "" ? 0 : Number(e.target.value);
                      setFormData({ ...formData, items: newItems });
                    }}
                    disabled={submitting}
                    className="w-full px-3 py-2 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-sm text-content"
                  />
                </div>
                <div className="main-640:col-span-1 flex justify-center main-640:pb-2">
                  <button
                    type="button"
                    disabled={submitting || formData.items.length <= 1}
                    onClick={() =>
                      setFormData({
                        ...formData,
                        items: formData.items.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label={t('common.delete')}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-danger hover:text-danger/80 disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-brand text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-brand/10 hover:bg-brand/90 transition-all mt-4 disabled:opacity-50"
          >
            {submitting
              ? t("common.saving") || "Saving..."
              : t("inventory.create_transfer_request")}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

const StockAdjustmentModal = ({ onClose, tenantId, item, branch: initialBranch, branches }: any) => {
  const router = useRouter();
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { error: toastError, success: toastSuccess, handleError } = useToast();
  // Opened from the per-item actions menu, the branch isn't known yet --
  // the user picks it here instead of it being implied by which branch
  // row they clicked (see inventory.select_branch below).
  const [selectedBranchId, setSelectedBranchId] = useState<string>(initialBranch?.id || "");
  const branch = initialBranch || (branches || []).find((b: Branch) => b.id === selectedBranchId);
  const needsBranchChoice = !initialBranch;
  const branchReady = !!branch;
  const [newQuantity, setNewQuantity] = useState(0);
  const [addQuantity, setAddQuantity] = useState(0);
  const [mode, setMode] = useState<"set" | "add">("add");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  // Fabric bought by the roll is added in rolls by default (count x content),
  // with a switch to type yards or meters directly. Stock is always meters.
  const isRollFabric = needsRollContent({ category: item.category_key || item.category, unit: item.unit });
  const isMeterStock = isRollFabric || (item.baseUnit || "meter") === "meter" && ["meter", "yard", "roll", "bolt"].includes(item.unit);
  const itemRoll = unitFieldsFromItem(item);
  const [addUnit, setAddUnit] = useState<"roll" | ContentUnit>(isRollFabric ? "roll" : "meter");
  const [rollContent, setRollContent] = useState<number>(itemRoll.rollContent);
  const [rollContentUnit, setRollContentUnit] = useState<ContentUnit>(itemRoll.contentUnit);
  const addQuantityMeters =
    addUnit === "roll"
      ? safeRound(addQuantity * contentToMeters(rollContent, rollContentUnit), 4)
      : contentToMeters(addQuantity, addUnit);
  // seen-ux-fixes-batch-task.md item 10 -- a plain .maybeSingle() query by
  // (branch_id, item_id) alone would throw once an item has more than one
  // branch_inventory row (one per variant); a variant must be picked first.
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [variantsLoaded, setVariantsLoaded] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  // Security audit 2026-10-25, fingerprint
  // apply_stock_movement.caller_supplied_random_operation_id: stable for
  // this modal's whole lifetime, so retrying the same submit attempt (e.g.
  // after a dropped response) reuses the same operationId and
  // apply_stock_movement's replay guard can actually catch the duplicate.
  // Closing and reopening the modal (a genuinely new adjustment) mounts a
  // fresh instance and gets a fresh id.
  const [adjustmentSessionId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    listVariants(item.id)
      .then((v) => setVariants(v))
      .catch(() => setVariants([]))
      .finally(() => setVariantsLoaded(true));
  }, [item.id]);

  const needsVariantChoice = variants.length > 0;
  const variantReady = !needsVariantChoice || !!selectedVariantId;

  useEffect(() => {
    if (!variantReady || !branch) return;
    // Fetch current quantity to pre-fill
    const fetchCurrent = async () => {
      let query = supabase.from("branch_inventory").select("quantity").eq("branch_id", branch.id).eq("item_id", item.id);
      query = selectedVariantId ? query.eq("variant_id", selectedVariantId) : query.is("variant_id", null);
      const { data } = await query.maybeSingle();
      if (data) setNewQuantity(data.quantity);
    };
    fetchCurrent();
  }, [branch?.id, item.id, selectedVariantId, variantReady]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branch) return;
    setLoading(true);
    try {
      // Was: read branch_inventory.quantity -> compute finalQuantity in JS
      // -> absolute write, then a separately-inserted (never verified
      // against the real row) ledger entry -- the exact race
      // ManualConversionModal right below this in the same file already
      // fixed via record_uom_conversion. Unified on the same style of
      // fix here: one transactional apply_stock_movement call (via
      // adjustStock) with a relative delta, negative-guarded and
      // ledgered from the real before/after values inside the database.
      let delta: number;
      if (mode === "add") {
        delta = isMeterStock ? addQuantityMeters : addQuantity;
      } else {
        // "set to an absolute value" still needs a current read to turn it
        // into a delta -- apply_stock_movement only accepts relative
        // deltas by design (see its own comment: that's what makes
        // concurrent operations serialize safely). A concurrent change in
        // the brief window between this read and the RPC call is still
        // possible for this specific "set" mode, same as
        // ManualConversionModal's own resolved_quantity calculation.
        let currentQuery = supabase.from("branch_inventory").select("quantity").eq("branch_id", branch.id).eq("item_id", item.id);
        currentQuery = selectedVariantId ? currentQuery.eq("variant_id", selectedVariantId) : currentQuery.is("variant_id", null);
        const { data: currentStock } = await currentQuery.maybeSingle();
        delta = newQuantity - (currentStock?.quantity || 0);
      }

      if (delta === 0) {
        setLoading(false);
        onClose();
        return;
      }

      await adjustStock({
        branchId: branch.id,
        itemId: item.id,
        variantId: selectedVariantId || null,
        quantity: delta,
        reason: mode === "add" ? "addition" : "adjustment",
        type: delta > 0 ? "in" : "out",
        staffId: currentStaff?.id || null,
        tenantId,
        operationId: `manual-adjust:${adjustmentSessionId}:${branch.id}:${item.id}:${selectedVariantId || "base"}`,
      });

      toastSuccess(t("inventory.adjustment_success"));
      onClose();
      router.refresh();
    } catch (error) {
      handleError(error as any, t("inventory.adjustment_failed"));
    } finally {
      setLoading(false);
    }
  };

  // seen-ui-responsive-alignment-audit-task.md, finding 03: a real dialog (focus, Esc, role).
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(dialogRef, onClose);
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-2 main-640:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-md"
        onClick={onClose}
      />
      <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="dialog-title-3-702"
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-md rounded-3xl shadow-2xl relative z-10 overflow-hidden"
      >
        <div className="p-4 main-640:p-6 border-b border-border flex justify-between items-center bg-surface-muted/50">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-warning text-white rounded-xl">
              <History size={20} />
            </div>
            <div>
              <h2 id="dialog-title-3-702" className="text-lg font-black text-content">
                {t("inventory.adjust_stock")}
              </h2>
              <p className="text-sm text-content-muted font-bold uppercase">
                {branch ? `${branch.name} • ${item.name}` : item.name}
                {selectedVariantId && ` — ${variants.find((v) => v.id === selectedVariantId)?.name || ""}`}
              </p>
            </div>
          </div>
          <button aria-label={t('common.close')}
            onClick={onClose}
            className="p-2 hover:bg-surface rounded-full transition-colors min-w-11 min-h-11 inline-flex items-center justify-center"
          >
            <X size={20} className="text-content-muted" />
          </button>
        </div>

        <form onSubmit={handleAdjust} className="p-4 main-640:p-6 space-y-6">
          {needsBranchChoice && (
            <div className="space-y-2">
              <label className="text-sm font-black text-content-muted uppercase ml-1">
                {t("inventory.select_branch", "اختر الفرع")}
              </label>
              <SmartSelect
                value={selectedBranchId}
                onChange={(val) => setSelectedBranchId(val)}
                options={(branches || []).map((b: Branch) => ({ value: b.id, label: b.name }))}
                placeholder={t("common.select", "اختر")}
              />
            </div>
          )}

          {needsVariantChoice && (
            <div className={cn("space-y-2", !branchReady && "opacity-40 pointer-events-none")}>
              <label className="text-sm font-black text-content-muted uppercase ml-1">
                {t("inventory.variants.select_to_adjust", "اختر السمة المطلوب تعديل مخزونها")}
              </label>
              <SmartSelect
                value={selectedVariantId}
                onChange={(val) => setSelectedVariantId(val)}
                options={variants.map((v) => ({ value: v.id, label: v.name }))}
                placeholder={t("common.select", "اختر")}
              />
            </div>
          )}

          <div className={cn("space-y-6", (!branchReady || (needsVariantChoice && !selectedVariantId)) && "opacity-40 pointer-events-none")}>
          <div className="flex p-1 bg-surface-muted rounded-2xl">
            <button
              type="button"
              onClick={() => setMode("add")}
              className={cn(
                "flex-1 py-2 rounded-xl text-sm font-black transition-all",
                mode === "add"
                  ? "bg-surface text-success shadow-sm"
                  : "text-content-muted",
              )}
            >
              {t("inventory.add_stock")}
            </button>
            <button
              type="button"
              onClick={() => setMode("set")}
              className={cn(
                "flex-1 py-2 rounded-xl text-sm font-black transition-all",
                mode === "set"
                  ? "bg-surface text-brand shadow-sm"
                  : "text-content-muted",
              )}
            >
              {t("inventory.set_total")}
            </button>
          </div>

          {mode === "add" ? (
            <div className="space-y-2">
              <label htmlFor="stock-adjust-quantity-add" className="text-sm font-black text-content-muted uppercase ml-1">
                {t("inventory.quantity_to_add")}
                {isMeterStock && ` (${t(`inventory.unit_${addUnit}`)})`}
              </label>
              {isMeterStock && (
                <div className="flex p-1 bg-surface-muted rounded-xl">
                  {((isRollFabric ? ["roll", "yard", "meter"] : ["meter", "yard"]) as Array<"roll" | ContentUnit>).map((u) => (
                    <button
                      key={u}
                      type="button"
                      aria-pressed={addUnit === u}
                      onClick={() => setAddUnit(u)}
                      className={cn(
                        "flex-1 py-1.5 rounded-lg text-sm font-black transition-all",
                        addUnit === u ? "bg-surface text-success shadow-sm" : "text-content-muted",
                      )}
                    >
                      {t(`inventory.unit_${u}`)}
                    </button>
                  ))}
                </div>
              )}
              <input
                id="stock-adjust-quantity-add"
                type="number"
                step="any"
                required
                autoFocus
                value={addQuantity}
                onChange={(e) => setAddQuantity(Number(e.target.value))}
                className="w-full px-4 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-success/20 focus:border-success font-black text-xl text-content"
              />
              {isMeterStock && addUnit === "roll" && (
                <div className="space-y-2 pt-1">
                  <label htmlFor="stock-adjust-roll-content" className="text-sm font-black text-content-muted uppercase ml-1">
                    {t("inventory.roll_content_this_shipment")}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="stock-adjust-roll-content"
                      type="number"
                      step="any"
                      min="0"
                      required
                      value={rollContent || ""}
                      onChange={(e) => setRollContent(e.target.value === "" ? 0 : Number(e.target.value))}
                      className="min-w-0 flex-1 px-4 py-2.5 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-success/20 focus:border-success font-bold text-content"
                    />
                    <div className="flex shrink-0 p-1 bg-surface border border-border rounded-xl">
                      {(["yard", "meter"] as ContentUnit[]).map((u) => (
                        <button
                          key={u}
                          type="button"
                          aria-pressed={rollContentUnit === u}
                          onClick={() => setRollContentUnit(u)}
                          className={cn(
                            "px-3 rounded-lg text-sm font-black transition-all",
                            rollContentUnit === u ? "bg-brand text-white" : "text-content-muted hover:bg-surface-muted",
                          )}
                        >
                          {t(`inventory.unit_${u}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {isMeterStock && addQuantity !== 0 && (
                <p className="text-sm font-bold text-content-muted" dir="auto">
                  {addUnit === "roll" && rollContent > 0
                    ? t("inventory.roll_total_line", {
                        count: addQuantity,
                        rollUnit: t(`inventory.unit_${item.unit}`),
                        content: rollContent,
                        contentUnit: t(`inventory.unit_${rollContentUnit}`),
                        total: safeRound(addQuantity * rollContent, 2),
                        meters: safeRound(addQuantityMeters, 2).toFixed(2),
                      })
                    : t("inventory.added_in_meters", { meters: safeRound(addQuantityMeters, 2).toFixed(2) })}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label htmlFor="stock-adjust-quantity-new" className="text-sm font-black text-content-muted uppercase ml-1">
                {t("inventory.new_total_stock")}
                {` (${t(`inventory.unit_${isMeterStock ? "meter" : item.baseUnit || item.unit}`)})`}
              </label>
              <input
                id="stock-adjust-quantity-new"
                type="number"
                min="0"
                required
                autoFocus
                value={newQuantity}
                onChange={(e) => setNewQuantity(Number(e.target.value))}
                className="w-full px-4 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-black text-xl text-content"
              />
            </div>
          )}
          <div className="space-y-2">
            <label htmlFor="stock-adjust-reason" className="text-sm font-black text-content-muted uppercase ml-1">
              {t("inventory.adjustment_reason")}
            </label>
            <textarea
              id="stock-adjust-reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Damaged stock, Correction..."
              className="w-full px-4 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-sm text-content min-h-[100px]"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !variantReady || !branchReady}
            className="w-full bg-brand text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-brand/10 hover:bg-brand/90 transition-all disabled:opacity-50"
          >
            {loading ? t("common.saving") : t("common.save")}
          </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const ManualConversionModal = ({ onClose, tenantId, item, branch: initialBranch, branches }: any) => {
  const router = useRouter();
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { error: toastError, success: toastSuccess, handleError } = useToast();
  // Opened from the per-item actions menu, the branch isn't known yet --
  // the user picks it here instead of it being implied by which branch
  // row they clicked (see inventory.select_branch below).
  const [selectedBranchId, setSelectedBranchId] = useState<string>(initialBranch?.id || "");
  const branch = initialBranch || (branches || []).find((b: Branch) => b.id === selectedBranchId);
  const needsBranchChoice = !initialBranch;
  const branchReady = !!branch;
  const [qty, setQty] = useState<number | "">("");
  const [conversionAction, setConversionAction] = useState<"unroll" | "bundle">("unroll");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [currentQty, setCurrentQty] = useState(0);

  const rate = Number(item.conversionRate) || 1;
  const largeUnit = item.unit || "roll";
  const smallUnit = item.baseUnit || "meter";

  useEffect(() => {
    if (!branch) return;
    const fetchCurrent = async () => {
      const { data } = await supabase
        .from("branch_inventory")
        .select("quantity")
        .eq("branch_id", branch.id)
        .eq("item_id", item.id)
        .maybeSingle();

      if (data) {
        setCurrentQty(data.quantity);
      }
    };
    fetchCurrent();
  }, [branch?.id, item.id]);

  const resultingQty = qty ? (conversionAction === "unroll" ? Number(qty) * rate : Number(qty) / rate) : 0;

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;                      // double-click guard: the old code had none
    if (!branch) return;
    if (!qty || Number(qty) <= 0) {
      toastError(t("errors.invalid_quantity"));
      return;
    }

    setLoading(true);
    try {
      /* ------------------------------------------------------------------
         Unrolling a bolt or bundling metres is REPACKAGING: the number of
         metres on hand does not change. `branch_inventory.quantity` is a
         single scalar held in the base unit (this modal labels it
         "المخزون الحالي بالأمتار"), so the old arithmetic —
             change = unroll ? +qty*rate : -(qty*rate)
         invented `qty*rate` metres on every unroll and destroyed 25x the
         previewed amount on every bundle. It also read the stock once when
         the modal opened and wrote back an absolute value, erasing any sale
         or transfer that happened in between.

         The whole operation now runs server-side in one transaction:
         validates the rate and the available stock, writes the conversion log
         and a net-zero ledger entry, and is idempotent on operationId.
         ------------------------------------------------------------------ */
      const operationId =
        (globalThis.crypto?.randomUUID?.() as string | undefined) ??
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const { error: rpcError } = await supabase.rpc("record_uom_conversion", {
        p_operation_id: operationId,
        p_branch_id: branch.id,
        p_item_id: item.id,
        p_direction: conversionAction,
        p_qty: Number(qty),
        p_notes: notes || null,
      });

      if (rpcError) throw rpcError;

      toastSuccess(t("inventory.conversion_success"));
      onClose();
      router.refresh();
    } catch (error) {
      handleError(error as any, t("inventory.conversion_failed"));
    } finally {
      setLoading(false);
    }
  };

  // seen-ui-responsive-alignment-audit-task.md, finding 03: a real dialog (focus, Esc, role).
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(dialogRef, onClose);
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-2 main-640:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-md"
        onClick={onClose}
      />
      <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="dialog-title-4-702"
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-md rounded-3xl shadow-2xl relative z-10 overflow-hidden border border-border p-4 main-640:p-8"
      >
        <button aria-label={t('common.close')}
          onClick={onClose}
          className="absolute top-6 right-6 p-2 hover:bg-surface-muted rounded-full text-content-muted transition-all min-w-11 min-h-11 inline-flex items-center justify-center"
        >
          <X size={20} />
        </button>

        <div className="flex flex-col items-center text-center space-y-4 mb-6">
          <div className="p-4 bg-brand/10 text-brand rounded-full">
            <Scale size={32} />
          </div>
          <div>
            <h3 id="dialog-title-4-702" className="text-xl font-black text-content">
              {t("inventory.manual_convert_action", "فك وتحويل يدوي للوحدات")}
            </h3>
            <p className="text-sm font-bold text-content-muted mt-1">
              {branch ? `${item.name} (${branch.name})` : item.name}
            </p>
          </div>
        </div>

        <form onSubmit={handleConvert} className="space-y-6">
          {needsBranchChoice && (
            <div className="space-y-2">
              <label className="text-sm font-black text-content-muted uppercase ml-1">
                {t("inventory.select_branch", "اختر الفرع")}
              </label>
              <SmartSelect
                value={selectedBranchId}
                onChange={(val) => setSelectedBranchId(val)}
                options={(branches || []).map((b: Branch) => ({ value: b.id, label: b.name }))}
                placeholder={t("common.select", "اختر")}
              />
            </div>
          )}

          <div className={cn("space-y-6", !branchReady && "opacity-40 pointer-events-none")}>
          {/* Conversion Action Toggle */}
          <div className="grid grid-cols-2 gap-2 bg-surface-muted p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setConversionAction("unroll")}
              className={cn(
                "py-2.5 rounded-xl text-sm font-black transition-all",
                conversionAction === "unroll" ? "bg-surface shadow-sm text-brand" : "text-content-muted hover:text-content"
              )}
            >
              {t("inventory.unroll", "فك (طاقة -> متر)")}
            </button>
            <button
              type="button"
              onClick={() => setConversionAction("bundle")}
              className={cn(
                "py-2.5 rounded-xl text-sm font-black transition-all",
                conversionAction === "bundle" ? "bg-surface shadow-sm text-brand" : "text-content-muted hover:text-content"
              )}
            >
              {t("inventory.bundle", "لف (متر -> طاقة)")}
            </button>
          </div>

          {/* Current Stock */}
          <div className="bg-surface-muted p-4 rounded-2xl border border-border/50 text-center">
            <p className="text-sm font-black text-content-muted uppercase">
              {t("inventory.current_stock", "المخزون الحالي بالأمتار")}
            </p>
            <p className="text-2xl font-black text-content mt-1">
              {currentQty.toFixed(2)} {String(t(`inventory.unit_${smallUnit}`, smallUnit))}
            </p>
            <p className="text-sm font-bold text-brand mt-1">
              1 {String(t(`inventory.unit_${largeUnit}`, largeUnit))} = {rate} {String(t(`inventory.unit_${smallUnit}`, smallUnit))}
            </p>
          </div>

          {/* Quantity Input */}
          <div className="space-y-2">
            <label htmlFor="manual-conversion-qty" className="text-sm font-black text-content-muted uppercase ml-1">
              {conversionAction === "unroll"
                ? t("inventory.qty_to_unroll", "عدد الطاقات المراد فكها")
                : t("inventory.qty_to_bundle", "عدد الأمتار المراد تحويلها لطاقة")}
            </label>
            <input
              id="manual-conversion-qty"
              required
              type="number"
              min="0.01"
              step="any"
              value={qty}
              onChange={(e) => setQty(e.target.value ? Number(e.target.value) : "")}
              placeholder={conversionAction === "unroll" ? t("inventory.example_unroll_qty") : t("inventory.example_bundle_qty")}
              className="w-full px-4 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-sm text-content"
            />
          </div>

          {/* Result Preview */}
          {qty && qty > 0 && (
            <div className="bg-brand/5 border border-brand/10 p-4 rounded-2xl text-center">
              <p className="text-sm font-black text-brand uppercase">
                {t("inventory.conversion_result_preview")}
              </p>
              <p className="text-lg font-black text-brand mt-1">
                {conversionAction === "unroll" ? (
                  <>
                    {Number(qty).toFixed(2)} {String(t(`inventory.unit_${largeUnit}`, largeUnit))}
                    {" \u2190 "}
                    {resultingQty.toFixed(2)} {String(t(`inventory.unit_${smallUnit}`, smallUnit))}
                  </>
                ) : (
                  <>
                    {Number(qty).toFixed(2)} {String(t(`inventory.unit_${smallUnit}`, smallUnit))}
                    {" \u2190 "}
                    {resultingQty.toFixed(2)} {String(t(`inventory.unit_${largeUnit}`, largeUnit))}
                  </>
                )}
              </p>
              <p className="text-sm font-bold text-content-muted mt-1">
                {t("inventory.repackaging_note")}
              </p>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-2">
            <label htmlFor="manual-conversion-notes" className="text-sm font-black text-content-muted uppercase ml-1">
              {t("common.notes", "ملاحظات")}
            </label>
            <textarea
              id="manual-conversion-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("inventory.example_conversion_note")}
              className="w-full px-4 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-sm text-content min-h-[80px]"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !branchReady}
            className="w-full bg-brand text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-brand/10 hover:bg-brand/90 transition-all disabled:opacity-50"
          >
            {loading ? t("common.processing", "جاري التحويل...") : t("inventory.execute_conversion", "تنفيذ التحويل")}
          </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

interface ProductImportRowView {
  rowNumber: number;
  name: string;
  skuText: string;
  status: 'valid' | 'duplicate_existing' | 'duplicate_in_file' | 'invalid';
  reason?: string;
  resolved?: ReturnType<typeof parseProductImportRows>[number]['resolved'];
}

/**
 * مراجعة-الفريق-التقني-الكامل-2026-10-19.md جلسة brainstorming (المنتجات،
 * ثاني كيان من ثلاثة: عملاء/منتجات/موردين -- انظر Customers.tsx's
 * CustomerImportModal للكيان الأول). كل منتج جديد يُنشأ هنا برصيد صفر دائماً
 * في كل الفروع، بنفس القرار المعماري المتعمَّد المطبَّق في handleAdd أعلاه
 * (AddItemModal) -- أمر الشراء (PurchaseOrders.tsx) هو الطريقة الوحيدة
 * لضخ الكميات الحقيقية لاحقاً، لا تُعاد هنا.
 *
 * الإدراج يحدث صفاً صفاً (لا إدراج جماعي واحد) عمداً: inventory_items.sku
 * وbarcode لهما قيد تكرار حقيقي في قاعدة البيانات
 * (uq_inventory_items_tenant_sku/barcode) -- فحص التكرار هنا يقلل الاحتمال
 * لكن لا يلغي نافذة سباق صغيرة (جهاز آخر يُنشئ نفس SKU في نفس اللحظة)؛
 * إدراج جماعي واحد كان سيفشل الدفعة كاملة عند أي تعارض كهذا، بينما الحلقة
 * هنا تعزل الصف المتعارض فقط ويكمل الباقي.
 */
const ProductImportModal = ({
  tenantId,
  branches,
  existingItems,
  onClose,
  onImported,
}: {
  tenantId: string;
  branches: Branch[];
  existingItems: InventoryItem[];
  onClose: () => void;
  onImported: () => void;
}) => {
  const { t } = useTranslation();
  const { dir, isRtl } = useDirection();
  const { error: toastError, success: toastSuccess } = useToast();
  const { inventoryCategories, isLegacyVertical } = useVerticalConfig();
  const categorySeed = useMemo(
    () =>
      isLegacyVertical
        ? LEGACY_INVENTORY_CATEGORY_SEED
        : inventoryCategories.map((c: any) => ({ category_key: c.category_key, label_ar: c.label_ar, measure_kind: c.measure_kind })),
    [isLegacyVertical, inventoryCategories]
  );
  const categoryPicker = useTenantCategoryPicker(tenantId, "inventory", categorySeed);

  const [step, setStep] = useState<'upload' | 'preview' | 'result'>('upload');
  const [rows, setRows] = useState<ReturnType<typeof parseProductImportRows>>([]);
  const [loading, setLoading] = useState(false);
  const [insertedCount, setInsertedCount] = useState(0);

  const translatedColumnAliases: Partial<Record<ProductImportField, string>> = Object.fromEntries(
    PRODUCT_IMPORT_COLUMN_FIELDS.map((field) => [
      field,
      t(`inventory.bulk_import_template_col_${field.replace(/([A-Z])/g, '_$1').toLowerCase()}`),
    ])
  );

  const handleDownloadTemplate = () => {
    const headers = PRODUCT_IMPORT_COLUMN_FIELDS.map((field) => translatedColumnAliases[field] as string);
    const worksheet = XLSX.utils.aoa_to_sheet([headers]);
    worksheet['!dir'] = dir;
    worksheet['!cols'] = headers.map(() => ({ wch: 20 }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, t('inventory.bulk_import_modal_title'));
    XLSX.writeFile(workbook, `${t('inventory.bulk_import_template_filename')}.xlsx`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const raw: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

        const headerRow = raw[0] ? raw[0].map((h: any) => String(h ?? '')) : [];
        const colIndex = mapProductImportHeaders(headerRow, translatedColumnAliases);

        const existingSkus = new Set(existingItems.map((i: any) => i.sku).filter(Boolean));
        const existingBarcodes = new Set(existingItems.map((i: any) => i.barcode).filter(Boolean));

        const parsed = parseProductImportRows(raw, colIndex, categoryPicker.options, existingSkus, existingBarcodes, {
          invalid: t('inventory.bulk_import_row_invalid'),
          duplicateSku: t('inventory.bulk_import_row_duplicate_sku'),
          duplicateBarcode: t('inventory.bulk_import_row_duplicate_barcode'),
          unknownCategory: t('inventory.bulk_import_row_unknown_category'),
          unknownUnit: t('inventory.bulk_import_row_unknown_unit'),
          unknownTaxType: t('inventory.bulk_import_row_unknown_tax_type'),
        });

        setRows(parsed);
        setStep('preview');
      } catch {
        toastError(t('inventory.bulk_import_failed'));
      } finally {
        setLoading(false);
        e.target.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  const validRows = rows.filter((r) => r.status === 'valid');
  const duplicateRows = rows.filter((r) => r.status === 'duplicate_existing' || r.status === 'duplicate_in_file');
  const invalidRows = rows.filter((r) => r.status === 'invalid');

  const handleConfirmImport = async () => {
    if (validRows.length === 0) return;
    setLoading(true);

    const { succeeded, failures, branchInventoryError } = await writeProductImportRows(
      supabase, validRows, branches, tenantId, t('inventory.bulk_import_row_invalid')
    );

    setInsertedCount(succeeded);
    if (failures.length > 0) {
      const failedRows: ProductImportRowView[] = failures.map((f) => ({
        rowNumber: f.rowNumber, name: f.name, skuText: f.skuText, status: 'invalid', reason: f.reason,
      }));
      setRows((prev) => [...prev.filter((r) => r.status !== 'valid'), ...failedRows as any]);
    }
    if (branchInventoryError) {
      toastError(t('inventory.bulk_import_branch_inventory_failed', 'تعذّر تهيئة مخزون الفروع لبعض المنتجات المستوردة، راجعها يدوياً من شاشة المخزون'));
    }
    if (succeeded > 0) onImported();
    toastSuccess(t('inventory.bulk_import_success', { count: succeeded }));
    setStep('result');
    setLoading(false);
  };

  const renderRowList = (list: ProductImportRowView[], icon: React.ReactNode, colorClass: string) => (
    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
      {list.map((r) => (
        <div key={r.rowNumber} className={cn("flex items-center gap-2 text-sm font-bold px-3 py-1.5 rounded-xl bg-surface-muted/60", colorClass)}>
          {icon}
          <span className="truncate">{r.name || '-'} ({r.skuText || '-'})</span>
          <span className="text-content-muted font-medium shrink-0">— {r.reason}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-2 main-640:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-md"
        onClick={step === 'result' ? undefined : onClose}
      />
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-2xl rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[90vh]"
        dir={dir}
      >
        <div className="p-4 main-640:p-8 border-b border-border flex justify-between items-center bg-surface-muted/50">
          <div className="flex items-center gap-4">
            <div className="p-4 bg-brand text-white rounded-2xl shadow-lg shadow-brand/10">
              <Upload size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-black text-content">{t('inventory.bulk_import_modal_title')}</h2>
              <p className="text-sm text-content-muted font-bold">{t('inventory.bulk_import_modal_subtitle')}</p>
            </div>
          </div>
          {step !== 'result' && (
            <button aria-label={t('common.close')} onClick={onClose} className="p-2 hover:bg-surface rounded-full transition-colors min-w-11 min-h-11 inline-flex items-center justify-center">
              <X size={24} className="text-content-muted" />
            </button>
          )}
        </div>

        <div className="p-4 main-640:p-8 space-y-6 overflow-y-auto">
          {step === 'upload' && (
            <>
              <button
                onClick={handleDownloadTemplate}
                className="w-full px-5 py-3 bg-surface-muted border border-border rounded-2xl flex items-center justify-center gap-2 text-content font-bold hover:bg-surface-muted/70 transition-all cursor-pointer"
              >
                <Download size={18} />
                {t('inventory.bulk_import_download_template')}
              </button>

              <div className="relative">
                <input
                  id="product-import-file"
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handleFileUpload}
                  disabled={loading}
                  className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-wait"
                />
                <div className="w-full px-5 py-6 bg-brand/5 border-2 border-dashed border-brand/20 rounded-2xl flex items-center justify-center gap-2 text-brand font-bold">
                  <Upload size={20} />
                  {loading ? t('common.loading') : t('inventory.choose_file')}
                </div>
              </div>

              <p className="text-sm text-content-muted font-medium px-1">{t('inventory.bulk_import_opening_balance_hint')}</p>
            </>
          )}

          {(step === 'preview' || step === 'result') && (
            <div className="space-y-4">
              {validRows.length === 0 && step === 'preview' ? (
                <p className="text-sm font-bold text-warning px-1">{t('inventory.bulk_import_no_valid_rows')}</p>
              ) : (
                <div className="flex items-center gap-2 text-sm font-black text-success px-1">
                  <CheckCircle2 size={18} />
                  {step === 'preview'
                    ? t('inventory.bulk_import_preview_summary', { count: validRows.length })
                    : `${insertedCount} ${t('inventory.bulk_import_result_success_header')}`}
                </div>
              )}

              {duplicateRows.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-sm font-black text-warning uppercase px-1">
                    {duplicateRows.length} {t('inventory.bulk_import_result_duplicate_header')}
                  </p>
                  {renderRowList(duplicateRows, <AlertCircle size={14} className="shrink-0" />, 'text-warning')}
                </div>
              )}

              {invalidRows.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-sm font-black text-danger uppercase px-1">
                    {invalidRows.length} {t('inventory.bulk_import_result_error_header')}
                  </p>
                  {renderRowList(invalidRows, <X size={14} className="shrink-0" />, 'text-danger')}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="sticky bottom-0 shrink-0 p-4 main-640:p-8 border-t border-border bg-surface flex justify-end gap-3">
          {step === 'preview' && (
            <>
              <button
                onClick={() => { setRows([]); setStep('upload'); }}
                className="px-6 py-3 bg-surface-muted text-content hover:bg-surface border border-border rounded-xl font-bold transition-all text-sm cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              {validRows.length > 0 && (
                <button
                  onClick={handleConfirmImport}
                  disabled={loading}
                  className="px-6 py-3 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-brand/20 cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                >
                  {t('inventory.bulk_import_confirm_button', { count: validRows.length })}
                </button>
              )}
            </>
          )}
          {step === 'result' && (
            <button aria-label={t('common.close')}
              onClick={onClose}
              className="px-6 py-3 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-brand/20 cursor-pointer"
            >
              {t('inventory.bulk_import_result_done')}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

const InventoryReports = ({ tenantId, items, branches, branchStock }: any) => {
  const { t } = useTranslation();
  const { isRtl } = useDirection();
  const [ledgerData, setLedgerData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [daysRange, setDaysRange] = useState<7 | 30>(30);

  useEffect(() => {
    if (!tenantId) return;

    const fetchLedger = async () => {
      setLoading(true);
      try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const { data, error } = await supabase
          .from("stock_ledger")
          .select("*")
          .eq("tenant_id", tenantId)
          .gte("created_at", thirtyDaysAgo.toISOString())
          .order("created_at", { ascending: true });

        if (!error && data) {
          setLedgerData(data);
        }
      } catch (err) {
        console.error("Error fetching stock ledger in InventoryReports:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchLedger();
  }, [tenantId]);

  // Generate dynamic 7 or 30 days stock movement trend data
  const trendData = useMemo(() => {
    const dates: string[] = [];
    const map = new Map<string, number>();

    // Generate last N days
    for (let i = daysRange - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      dates.push(dateStr);
      map.set(dateStr, 0);
    }

    // Accumulate ledger changes per date
    ledgerData.forEach((entry) => {
      const dateStr = entry.created_at ? entry.created_at.split("T")[0] : "";
      if (map.has(dateStr)) {
        map.set(dateStr, map.get(dateStr)! + (entry.change || 0));
      }
    });

    // Format for Recharts
    return dates.map((date) => ({
      date: new Date(date).toLocaleDateString(localeOf(), {
        day: "numeric",
        month: "short",
      }),
      change: map.get(date) || 0,
    }));
  }, [ledgerData, daysRange, isRtl]);

  const filteredLedgerData = useMemo(() => {
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() - daysRange);
    return ledgerData.filter((entry) => new Date(entry.created_at) >= limitDate);
  }, [ledgerData, daysRange]);

  const categoryData = [
    {
      name: t("inventory.category_fabric"),
      value: items.filter((i: any) => isLengthItem(i)).length,
    },
    {
      name: t("inventory.category_thread"),
      value: items.filter((i: any) => i.category === "thread").length,
    },
    {
      name: t("inventory.category_button"),
      value: items.filter((i: any) => i.category === "button").length,
    },
    {
      name: t("inventory.category_lining"),
      value: items.filter((i: any) => i.category === "lining").length,
    },
    {
      name: t("inventory.category_ready_made"),
      value: items.filter((i: any) => i.category === "ready_made").length,
    },
  ];

  const stockByBranch = branches.map((b: any) => ({
    name: b.name,
    stock: Object.values(branchStock)
      .flat()
      .filter((s: any) => s.branchId === b.id)
      .reduce((sum: number, s: any) => sum + s.quantity, 0),
  }));

  const COLORS = ["var(--brand)", "var(--success)", "var(--warning)", "var(--danger)", "#8B5CF6"];

  return (
    <div className="space-y-8">
      {/* Stock Movement Trend */}
      <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm">
        <div className="flex flex-col main-640:flex-row main-640:items-center justify-between gap-4 mb-8">
          <h3 className="text-xl font-black text-content flex items-center gap-3">
            <TrendingUp className="text-brand" />
            {t("inventory.stock_movement_trend")}
          </h3>
          
          <div className="flex items-center gap-2 bg-surface-muted p-1 rounded-2xl border border-border self-start main-640:self-auto">
            <button
              onClick={() => setDaysRange(7)}
              className={cn(
                "px-4 py-1.5 rounded-xl text-sm font-black transition-all",
                daysRange === 7
                  ? "bg-brand text-white shadow-sm"
                  : "text-content-muted hover:text-content"
              )}
            >
              {t("common.7_days", "7 أيام")}
            </button>
            <button
              onClick={() => setDaysRange(30)}
              className={cn(
                "px-4 py-1.5 rounded-xl text-sm font-black transition-all",
                daysRange === 30
                  ? "bg-brand text-white shadow-sm"
                  : "text-content-muted hover:text-content"
              )}
            >
              {t("common.30_days", "30 يوم")}
            </button>
          </div>
        </div>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--border)"
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 14, fontWeight: 700 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 14, fontWeight: 700 }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "1rem",
                  border: "none",
                  boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                }}
              />
              <Line
                type="monotone"
                dataKey="change"
                stroke="var(--brand)"
                strokeWidth={4}
                dot={{ r: 6, fill: "var(--brand)" }}
                activeDot={{ r: 8 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 main-900:grid-cols-2 gap-8">
        {/* Stock by Category */}
        <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm">
          <h3 className="text-xl font-black text-content mb-8 flex items-center gap-3">
            <Tag className="text-brand" />
            {t("inventory.stock_by_category")}
          </h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {categoryData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={COLORS[index % COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
            {categoryData.map((entry, index) => (
              <div key={entry.name} className="flex items-center gap-2">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: COLORS[index % COLORS.length] }}
                />
                <span className="text-sm font-bold text-content-muted">
                  {entry.name}: {entry.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Stock by Branch */}
        <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm">
          <h3 className="text-xl font-black text-content mb-8 flex items-center gap-3">
            <Warehouse className="text-brand" />
            {t("inventory.stock_by_location")}
          </h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockByBranch}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 14, fontWeight: 700 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 14, fontWeight: 700 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "1rem",
                    border: "none",
                    boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
                  }}
                  cursor={{ fill: "rgba(15, 110, 150, 0.05)" }}
                />
                <Bar
                  dataKey="stock"
                  fill="var(--brand)"
                  radius={[8, 8, 0, 0]}
                  barSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Audit Trail */}
      <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <h3 className="text-xl font-black text-content flex items-center gap-3">
            <History className="text-brand" />
            {t("inventory.audit_trail")}
          </h3>
        </div>
        
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Clock className="animate-spin text-brand shrink-0" size={24} />
          </div>
        ) : filteredLedgerData.length === 0 ? (
          <div className="space-y-4">
            <p className="text-content-muted font-medium text-center py-12 bg-surface-muted rounded-3xl border-2 border-dashed border-border">
              {t("inventory.no_audit_trail_yet", "لا توجد حركات مخزون مسجلة بعد")}
            </p>
          </div>
        ) : (
          <div className="rounded-3xl border border-border overflow-hidden">
            <ResponsiveTable
              breakpoint="sm"
              cards={[...filteredLedgerData].reverse().slice(0, 30).map((ledger: any) => {
                const item = items.find((i: any) => i.id === ledger.item_id);
                const branch = branches.find((b: any) => b.id === ledger.branch_id);
                return (
                  <div key={ledger.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-content">{item?.name || ledger.item_name || t("common.unknown")}</div>
                        <div className="text-sm text-content-muted font-medium mt-0.5">{branch?.name || t("common.unknown")}</div>
                      </div>
                      <span className={`shrink-0 px-3 py-1 rounded-lg text-sm font-black ${ledger.change > 0 ? 'bg-success/10 text-success' : ledger.change < 0 ? 'bg-danger/10 text-danger' : 'bg-content-muted/10 text-content-muted'}`}>
                        {ledger.change > 0 ? '+' : ''}{ledger.change}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-sm text-content-muted font-medium">
                      <span>
                        {ledger.type === "addition"
                          ? t("inventory.addition", "إضافة")
                          : ledger.type === "adjustment"
                          ? t("inventory.adjustment", "تسوية")
                          : ledger.type}
                        {" • "}
                        {ledger.staff_name || "—"}
                      </span>
                      <span>
                        {new Date(ledger.created_at).toLocaleString(localeOf(), {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit"
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
              table={
                <table className="w-full text-right min-w-max">
                  <thead className="bg-surface-muted text-content-muted text-sm border-b border-border">
                    <tr>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("common.date")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("inventory.item_name")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("inventory.branch")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("reconciliation.difference")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("inventory.type")}</th>
                      <th className="px-6 py-4 font-black uppercase text-sm">{t("reconciliation.reconciled_by")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {[...filteredLedgerData].reverse().slice(0, 30).map((ledger: any) => {
                      const item = items.find((i: any) => i.id === ledger.item_id);
                      const branch = branches.find((b: any) => b.id === ledger.branch_id);
                      return (
                        <tr key={ledger.id} className="hover:bg-surface-muted transition-colors group">
                          <td className="px-6 py-4 text-sm text-content-muted font-medium">
                            {new Date(ledger.created_at).toLocaleString(localeOf(), {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit"
                            })}
                          </td>
                          <td className="px-6 py-4 font-bold text-content">{item?.name || ledger.item_name || t("common.unknown")}</td>
                          <td className="px-6 py-4 text-sm font-bold text-content-muted">{branch?.name || t("common.unknown")}</td>
                          <td className="px-6 py-4">
                            <span className={`px-3 py-1 rounded-lg text-sm font-black ${ledger.change > 0 ? 'bg-success/10 text-success' : ledger.change < 0 ? 'bg-danger/10 text-danger' : 'bg-content-muted/10 text-content-muted'}`}>
                              {ledger.change > 0 ? '+' : ''}{ledger.change}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-content-muted font-medium">
                            {ledger.type === "addition"
                              ? t("inventory.addition", "إضافة")
                              : ledger.type === "adjustment"
                              ? t("inventory.adjustment", "تسوية")
                              : ledger.type}
                          </td>
                          <td className="px-6 py-4 text-sm text-content-muted font-medium">{ledger.staff_name || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              }
            />
          </div>
        )}
      </div>
    </div>
  );
};

const EditItemModal = ({ onClose, tenantId, item, branches }: any) => {
  const router = useRouter();
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { error: toastError, success: toastSuccess, handleError } = useToast();
  const { inventoryCategories, isLegacyVertical, vertical } = useVerticalConfig();
  const categorySeed = useMemo(
    () =>
      isLegacyVertical
        ? LEGACY_INVENTORY_CATEGORY_SEED
        : inventoryCategories.map((c: any) => ({ category_key: c.category_key, label_ar: c.label_ar, measure_kind: c.measure_kind })),
    [isLegacyVertical, inventoryCategories]
  );
  const categoryPicker = useTenantCategoryPicker(tenantId, "inventory", categorySeed);
  const [suppliersList, setSuppliersList] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  const isEditItem = true;
  const [formData, setFormData] = useState({
    name: item.name || "",
    // category_key (الفعلي) أولاً إن وُجد، وإلا القيمة القديمة (صفوف قبل هذا العمود).
    category: item.category_key || item.category || "fabric",
    unit: item.unit || "meter",
    ...unitFieldsFromItem(item),
    fabricWidthCm: Number(item.fabric_width_cm) || 0,
    minThreshold: item.min_threshold || 10,
    pricePerUnit: item.price_per_unit || 0,
    costPrice: item.costPrice || 0,
    description: item.productDescription || item.description || "",
    sku: item.sku || "",
    barcode: item.barcode || "",
    collarType: item.collar_type || "",
    cuffType: item.cuff_type || "",
    pocketType: item.pocket_type || "",
    chestStyle: item.chest_style || "",
    taxType: (item.taxType || "exclusive") as "inclusive" | "exclusive" | "exempt",
    mainImage:
      Array.isArray(item.images) && item.images.length > 0
        ? item.images[0]?.url || item.images[0] || ""
        : "",
    showInPos: item.show_in_pos !== false,
    supplierId: item.supplier_id || item.supplierId || "",
    openingBalance: item.opening_balance || item.openingBalance || 0,
    wholesalePrice: Number(item.wholesalePrice ?? item.wholesale_price) || 0,
    isService: !!(item.isService ?? item.is_service),
    addsToUrgent: !!(item.addsToUrgent ?? item.adds_to_urgent),
    trackRolls: !!(item.trackRolls ?? item.track_rolls),
  });

  useEffect(() => {
    const fetchSuppliers = async () => {
      const { data } = await supabase
        .from("suppliers")
        .select("id, name")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });
      if (data) {
        setSuppliersList(data);
      }
    };
    fetchSuppliers();
  }, [tenantId]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const missing: string[] = [];
    const errors: Record<string, boolean> = {};
    if (!formData.name.trim()) {
      errors.name = true;
      missing.push(t("inventory.item_name"));
    }
    if (!formData.pricePerUnit || formData.pricePerUnit <= 0) {
      errors.pricePerUnit = true;
      missing.push(t("inventory.selling_price_label"));
    }
    if (!formData.costPrice || formData.costPrice <= 0) {
      errors.costPrice = true;
      missing.push(t("inventory.cost_price_label"));
    }
    if (needsRollContent(formData) && !(Number(formData.rollContent) > 0)) {
      errors.rollContent = true;
      missing.push(t("inventory.roll_content"));
    }
    setFieldErrors(errors);
    if (missing.length > 0) {
      toastError(t("inventory.missing_fields_prompt", { fields: missing.join(t("common.list_separator")) }));
      setTimeout(() => {
        const errorTarget = document.querySelector(".ring-danger, [aria-invalid='true']");
        errorTarget?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 50);
      return;
    }

    setSubmitting(true);
    try {
      const updateData: any = {
        name: formData.name,
        category: mapCategoryKeyToLegacyCategory(formData.category),
        category_key: formData.category,
        unit: formData.unit,
        ...resolveUnitColumns(formData),
        fabric_width_cm: isFabricCategory(formData.category) && formData.fabricWidthCm > 0 ? formData.fabricWidthCm : null,
        min_threshold: formData.minThreshold,
        price_per_unit: formData.pricePerUnit,
        // A fabric store's wholesale price; none = NULL (seen-open-verticals-task.md, wave 1).
        wholesale_price: Number((formData as any).wholesalePrice) > 0 ? Number((formData as any).wholesalePrice) : null,
        is_service: !!(formData as any).isService,
        adds_to_urgent: !!(formData as any).isService && !!(formData as any).addsToUrgent,
        track_rolls: !(formData as any).isService && !!(formData as any).trackRolls,
        description: encodeInventoryDescription(formData.costPrice, formData.taxType, formData.description),
        sku: formData.sku ? formData.sku.replace(/\D/g, '') : generateSKU(),
        barcode: formData.barcode,
        images: formData.mainImage ? [{ url: formData.mainImage }] : undefined,
        collar_type:
          formData.category === "ready_made" ? formData.collarType : null,
        cuff_type:
          formData.category === "ready_made" ? formData.cuffType : null,
        pocket_type:
          formData.category === "ready_made" ? formData.pocketType : null,
        chest_style:
          formData.category === "ready_made" ? formData.chestStyle : null,
        show_in_pos: formData.showInPos,
        supplier_id: formData.supplierId || null,
        opening_balance: formData.openingBalance || 0,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from("inventory_items")
        .update(updateData)
        .eq("id", item.id);

      if (error) throw error;

      onClose();
      router.refresh();
      toastSuccess(t("inventory.edit_success", "Product updated successfully"));
    } catch (error) {
      setSubmitting(false);
      handleError(error as any, t("inventory.edit_failed", "Failed to update product"));
    }
  };

  // seen-ui-responsive-alignment-audit-task.md, finding 03: a real dialog (focus, Esc, role).
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(dialogRef, onClose);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 main-640:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-md"
        onClick={onClose}
      />
      <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="dialog-title-5-702"
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-3xl rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[95vh] main-640:max-h-[90vh]"
      >
        <div className="p-4 main-640:p-8 border-b border-border flex justify-between items-center bg-surface-muted/50">
          <div className="flex items-center gap-2 main-640:gap-4">
            <div className="p-2.5 main-640:p-4 bg-brand text-white rounded-xl main-640:rounded-2xl shadow-lg shadow-brand/10 shrink-0">
              <Plus size={20} className="main-640:size-6" />
            </div>
            <div>
              <h2 id="dialog-title-5-702" className="text-lg main-640:text-2xl font-black text-content">
                {t("common.edit")} : {item.name}
              </h2>
              <p className="text-sm text-content-muted font-bold uppercase">
                {t("inventory.master_catalog")}
              </p>
            </div>
          </div>
          <button aria-label={t('common.close')}
            onClick={onClose}
            className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm min-w-11 min-h-11 inline-flex items-center justify-center"
          >
            <X size={20} className="text-content-muted main-640:size-6" />
          </button>
        </div>

        <form onSubmit={handleUpdate} dir={dir} className="p-4 main-640:p-8 space-y-4 main-640:space-y-8 overflow-y-auto text-right">
          <ProductFormFields
            showWholesalePrice={vertical === 'fabric_store'}
            showServiceToggle={vertical !== 'mens_tailoring'}
            showRollTracking={vertical === 'fabric_store'}
            idPrefix="edit-item"
            tenantId={tenantId}
            formData={formData}
            setFormData={setFormData}
            fieldErrors={fieldErrors}
            setFieldErrors={setFieldErrors}
            categoryPicker={categoryPicker}
            suppliersList={suppliersList}
            handleError={handleError}
            // Once, when the item is added; later changes go through the stock count.
            showOpeningBalance={false}
          />

          <ProductVariantsSection tenantId={tenantId} itemId={item.id} branches={branches} baseSku={item.sku} basePrice={Number(item.pricePerUnit) || 0} />

          <div className="sticky bottom-0 bg-surface -mx-4 main-640:-mx-8 -mb-4 main-640:-mb-8 px-4 main-640:px-8 pb-4 main-640:pb-8 flex flex-col main-640:flex-row main-640:justify-end gap-3 main-640:gap-4 pt-6 border-t border-border">
            <button aria-label={t('common.close')}
              type="button"
              onClick={onClose}
              className="w-full main-640:w-auto px-8 py-3 bg-surface text-content font-bold rounded-2xl border-2 border-border hover:bg-surface-muted transition-colors order-2 main-640:order-1"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={cn(
                "w-full main-640:w-auto px-12 py-3 text-white font-bold rounded-2xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 order-1 main-640:order-2",
                submitting ? "bg-brand/50 cursor-not-allowed shadow-none" : "bg-brand shadow-brand/20 hover:bg-brand/90"
              )}
            >
              {submitting ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-current" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>{t("inventory.saving_loading")}</span>
                </>
              ) : (
                t("common.save_changes")
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default InventoryManager;
