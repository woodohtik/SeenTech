import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ClipboardList,
  ChevronDown,
  Trash2,
  Plus,
  Minus,
  Save,
  HelpCircle,
  Shield,
  FileText,
  Database,
  Lock,
  Check,
  X,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  Copy,
} from "lucide-react";
import { supabase } from "../../lib/supabase/client";
import { useTranslation } from "react-i18next";
import { localeOf, useDirection } from "../../lib/direction";
import { useStaff } from "../../contexts/StaffContext";
import { useToast } from "../../contexts/ToastContext";
import { usePermissions } from "../../hooks/usePermissions";
import { cn } from "../../lib/utils";
import { SmartSelect } from "../ui/SmartSelect";
import { IconInput } from "../ui/IconInput";
import { Branch, InventoryItem, BranchInventory } from "../../types";
import { motion, AnimatePresence } from "motion/react";

// Dynamic types representing the database schemas for proper TypeScript validation
export interface InventoryAdjustmentHeader {
  id: string;
  tenant_id: string;
  branch_id: string;
  reference_number: string;
  status: "Draft" | "Approved" | "Cancelled";
  adjustment_type: "Physical Count" | "Damage" | "Loss" | "Internal Use";
  created_by: string;
  created_by_name: string;
  approved_by?: string;
  approved_by_name?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface AdjustmentItemDetail {
  id: string;
  tenant_id: string;
  adjustment_id: string;
  product_id: string;
  product_name: string;
  system_qty: number;
  physical_qty: number;
  variance_qty: number;
  unit_cost: number;
  total_variance_cost: number;
  reason?: string;
}

interface InventoryAdjustmentProps {
  tenantId: string;
  items: InventoryItem[];
  branches: Branch[];
  branchStock: Record<string, BranchInventory[]>;
  itemsWithVariants?: string[];
  onRefresh: () => void;
}

export const InventoryAdjustment: React.FC<InventoryAdjustmentProps> = ({
  tenantId,
  items,
  branches,
  branchStock,
  itemsWithVariants = [],
  onRefresh,
}) => {
  const { t } = useTranslation();
  const { isRtl } = useDirection();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const { error: toastError, success: toastSuccess, handleError } = useToast();

  // Active sub-section within the reconciliation module
  const [activeSubTab, setActiveSubTab] = useState<"new_adjustment" | "adjustment_history">("new_adjustment");

  // State for active reconciliation session
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [adjustmentType, setAdjustmentType] = useState<"Physical Count" | "Damage" | "Loss" | "Internal Use">("Physical Count");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  
  // Custom states for draft entries
  const [actualCounts, setActualCounts] = useState<Record<string, number>>({});
  const [unitCosts, setUnitCosts] = useState<Record<string, number>>({});
  const [itemReasons, setItemReasons] = useState<Record<string, string>>({});
  const [touchedItems, setTouchedItems] = useState<Record<string, boolean>>({});
  
  const [globalNotes, setGlobalNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isApprovedState, setIsApprovedState] = useState<boolean>(true); // Toggle Draft vs Direct Approval
  const [isSchemaMissing, setIsSchemaMissing] = useState<boolean>(false);

  // Historical state
  const [history, setHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<any | null>(null);
  const [historyItemDetails, setHistoryItemDetails] = useState<any[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Generate unique Reference Number for the reconciliation operation.
  // Depends only on the branch, not on touchedItems -- that state changes on
  // every keystroke while counting, which used to regenerate this number
  // (and the on-screen "auto reference") on every quantity edit instead of
  // once per session.
  const computedReferenceNumber = useMemo(() => {
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.floor(1000 + Math.random() * 9000);
    const prefix = "ADJ";
    return `${prefix}-${timestamp}-${random}`;
  }, [selectedBranchId]);

  // Schema liveness check for inventory_adjustments table
  useEffect(() => {
    if (!tenantId) return;
    const checkTableSchema = async () => {
      const { error } = await supabase
        .from("inventory_adjustments")
        .select("id")
        .limit(1);
      
      if (error && (
        error.message?.includes("public.inventory_adjustments") || 
        error.message?.includes("relation \"inventory_adjustments\" does not exist") || 
        error.code === "PGRST116" || 
        error.code === "42P01"
      )) {
        setIsSchemaMissing(true);
      } else {
        setIsSchemaMissing(false);
      }
    };
    checkTableSchema();
  }, [tenantId]);

  // Check RBAC Permissions via the same effective-permissions system (role
  // defaults + per-staff overrides) the rest of the app uses -- this used to
  // be a hardcoded role list here, which ignored any tenant-configured
  // per-staff permission overrides for 'inventory.reconcile'.
  const hasApprovePermission = hasPermission("inventory.reconcile");

  // P4 (OPERATIONS-11): approve a count that was saved as a draft. The server
  // re-reads each line's stock as it is now and applies the difference.
  const [approvingDraft, setApprovingDraft] = useState(false);
  const approveDraft = async (adjustmentId: string) => {
    setApprovingDraft(true);
    try {
      const { error } = await supabase.rpc("approve_stock_take_draft", {
        p_operation_id: globalThis.crypto.randomUUID(),
        p_adjustment_id: adjustmentId,
      });
      if (error) throw error;
      toastSuccess(t("inventory.draft_approved", "اعتُمد الجرد وطُبّقت الفروق على الرصيد الحالي"));
      setSelectedHistoryItem(null);
      void fetchAdjustmentHistory();
    } catch (err) {
      handleError(err as any, t("inventory.draft_approve_failed", "تعذّر اعتماد الجرد"));
    } finally {
      setApprovingDraft(false);
    }
  };

  // Categories list
  const categories = useMemo(() => {
    const list = new Set<string>();
    items.forEach((item) => {
      if (item.category) list.add(item.category);
    });
    return Array.from(list);
  }, [items]);

  // Reset the temporary session when changing branch
  const handleBranchChange = (branchId: string) => {
    setSelectedBranchId(branchId);
    setActualCounts({});
    setUnitCosts({});
    setItemReasons({});
    setTouchedItems({});
    setGlobalNotes("");
  };

  // Get current book stock for an item in a specific branch
  const getBookStock = (itemId: string): number => {
    if (!selectedBranchId) return 0;
    const stocks = branchStock[itemId] || [];
    const bInventory = stocks.find((bi) => bi.branchId === selectedBranchId);
    return bInventory ? bInventory.quantity : 0;
  };

  // Get default unit cost (cost price) for WAC calculations
  const getUnitCost = (item: InventoryItem): number => {
    return item.pricePerUnit || 0;
  };

  // Handles modifying physical quantity inside smart table
  const handleActualStockChange = (itemId: string, valStr: string) => {
    const val = valStr === "" ? 0 : parseFloat(valStr);
    if (isNaN(val)) return;

    setActualCounts((prev) => ({ ...prev, [itemId]: Math.max(0, val) }));
    setTouchedItems((prev) => ({ ...prev, [itemId]: true }));
  };

  // Adjust count by increments
  const handleAdjustCount = (itemId: string, increment: boolean) => {
    const currentActual = touchedItems[itemId]
      ? actualCounts[itemId] ?? 0
      : getBookStock(itemId);

    const step = 1;
    const nextVal = Math.max(0, currentActual + (increment ? step : -step));
    setActualCounts((prev) => ({ ...prev, [itemId]: nextVal }));
    setTouchedItems((prev) => ({ ...prev, [itemId]: true }));
  };

  // Modifying cost price at reconciliation
  const handleCostChange = (itemId: string, costStr: string) => {
    const cost = costStr === "" ? 0 : parseFloat(costStr);
    if (isNaN(cost)) return;

    setUnitCosts((prev) => ({ ...prev, [itemId]: Math.max(0, cost) }));
  };

  // Row specific reason change
  const handleItemReasonChange = (itemId: string, reason: string) => {
    setItemReasons((prev) => ({ ...prev, [itemId]: reason }));
  };

  // Copy book stock to actual for item
  const handleCopyBookStock = (item: InventoryItem) => {
    const book = getBookStock(item.id);
    const cost = getUnitCost(item);

    setActualCounts((prev) => ({ ...prev, [item.id]: book }));
    setUnitCosts((prev) => ({ ...prev, [item.id]: cost }));
    setTouchedItems((prev) => ({ ...prev, [item.id]: true }));
  };

  // Match all items in search view to book quantity
  const handleSetAllToBook = () => {
    const newCounts = { ...actualCounts };
    const newCosts = { ...unitCosts };
    const newTouched = { ...touchedItems };

    filteredItems.forEach((item) => {
      newCounts[item.id] = getBookStock(item.id);
      newCosts[item.id] = getUnitCost(item);
      newTouched[item.id] = true;
    });

    setActualCounts(newCounts);
    setUnitCosts(newCosts);
    setTouchedItems(newTouched);
    toastSuccess(t("inventory.all_matched_book", "تم استيراد الرصيد الدفتري لكافة المواد المعروضة في القائمة."));
  };

  // Reset current session
  const handleReset = () => {
    setActualCounts({});
    setUnitCosts({});
    setItemReasons({});
    setTouchedItems({});
    setGlobalNotes("");
    toastSuccess(t("inventory.reset_success", "تم إلغاء التعديلات بنجاح."));
  };

  // Filter items based on search and selected category
  const filteredItems = useMemo(() => {
    if (!selectedBranchId) return [];

    // seen-cto-code-review-2026-11-13.md C8: this screen counts by whole
    // item, not by variant -- a product with variants (color/size) would
    // have no way here to say which variant was actually counted, and
    // approve_stock_take requires a specific variant_id per line. Items
    // with variants are excluded (same pattern as StockTransferWorkflow)
    // until this module gets its own variant picker.
    return items.filter((item) => {
      if (itemsWithVariants.includes(item.id)) return false;
      const matchesSearch =
        item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.nameEn && item.nameEn.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (item.sku && item.sku.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (item.barcode && item.barcode.includes(searchTerm));

      if (!matchesSearch) return false;

      if (selectedCategory !== "all" && item.category !== selectedCategory) {
        return false;
      }

      return true;
    });
  }, [items, selectedBranchId, searchTerm, selectedCategory, itemsWithVariants]);

  // Compute stats dynamically in real-time
  const sessionStats = useMemo(() => {
    let touchedCount = 0;
    let netFinancialImpact = 0;
    let totalItemsWithDeficit = 0;
    let totalItemsWithSurplus = 0;

    Object.keys(touchedItems).forEach((itemId) => {
      if (touchedItems[itemId]) {
        touchedCount++;
        const item = items.find((i) => i.id === itemId);
        if (!item) return;

        const book = getBookStock(itemId);
        const actual = actualCounts[itemId] ?? 0;
        const diff = actual - book;
        const cost = unitCosts[itemId] ?? getUnitCost(item);
        const impact = diff * cost;

        netFinancialImpact += impact;

        if (diff < 0) {
          totalItemsWithDeficit++;
        } else if (diff > 0) {
          totalItemsWithSurplus++;
        }
      }
    });

    return {
      touchedCount,
      netFinancialImpact,
      totalItemsWithDeficit,
      totalItemsWithSurplus,
    };
  }, [touchedItems, actualCounts, unitCosts, selectedBranchId, items, branchStock]);

  // Fetch past reconciliation history
  const fetchAdjustmentHistory = async () => {
    setHistoryLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("No user authorization token found");

      const response = await fetch("/api/inventory-adjustments", {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const errJson = await response.json();
        if (
          errJson.error?.includes("public.inventory_adjustments") || 
          errJson.error?.includes("relation \"inventory_adjustments\" does not exist")
        ) {
          setIsSchemaMissing(true);
          setHistory([]);
          return;
        }
        throw new Error(errJson.error || "Failed to load history");
      }

      const data = await response.json();
      setHistory(data || []);
      setIsSchemaMissing(false);
    } catch (err: any) {
      console.error("Error fetching adjustment history:", err);
      if (
        err.message?.includes("public.inventory_adjustments") || 
        err.message?.includes("relation \"inventory_adjustments\" does not exist")
      ) {
        setIsSchemaMissing(true);
        setHistory([]);
      } else {
        handleError(err as any, t("inventory.fetch_history_failed", "فشل جلب سجلات الجرد والتسوية"));
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  // Fetch detailed items for a historical adjustment row
  const fetchAdjustmentDetails = async (adjustment: any) => {
    setSelectedHistoryItem(adjustment);
    setDetailsLoading(true);
    setHistoryItemDetails([]);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("No user authorization token found");

      const response = await fetch(`/api/inventory-adjustments/${adjustment.id}/items`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const errJson = await response.json();
        throw new Error(errJson.error || "Failed to load details");
      }

      const data = await response.json();
      setHistoryItemDetails(data || []);
    } catch (err) {
      console.error("Error fetching adjustment details:", err);
      handleError(err as any, t("inventory.fetch_details_failed", "فشل جلب تفاصيل مستند التسوية"));
    } finally {
      setDetailsLoading(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === "adjustment_history" && tenantId) {
      fetchAdjustmentHistory();
    }
  }, [activeSubTab, tenantId]);

  // Execute full atomic ACID transaction (simulation / database writes)
  const handleCommitReconciliation = async () => {
    if (!selectedBranchId) return;

    if (isSchemaMissing) {
      toastError(t("inventory.schema_missing_save_blocked", "لا يمكن حفظ المستند لعدم تفعيل الجداول في قاعدة البيانات الخاصة بك. يرجى تفعيلها أولاً."));
      return;
    }

    const itemsToAdjust = Object.keys(touchedItems).filter(
      (itemId) => touchedItems[itemId]
    );

    if (itemsToAdjust.length === 0) {
      toastError(t("inventory.no_items_adjusted", "يرجى تعديل كمية مادة واحدة على الأقل قبل حفظ المستند."));
      return;
    }

    // stock_ledger.staff_id is a UUID column -- without this guard a
    // missing currentStaff.id would fall through to the "unknown" string
    // fallback below and fail the write with a raw Postgres type error.
    if (!currentStaff?.id) {
      toastError(t("inventory.no_staff_session", "تعذر تحديد هوية الموظف الحالي. يرجى إعادة تسجيل الدخول والمحاولة مجدداً."));
      return;
    }

    setSubmitting(true);
    try {
      // seen-cto-code-review-2026-11-13.md C8: the former POST /api/
      // inventory-adjustments route ran entirely through a service-role
      // client with no server-side role check at all (hasApprovePermission
      // below was only ever enforced in this component), updated
      // branch_inventory with no variant_id filter (so one variant's count
      // could overwrite every sibling variant's row), and wrote the
      // absolute quantity this screen had cached rather than a live delta.
      // approve_stock_take is now the real enforcement point: it rejects
      // "Approved" from anyone who isn't owner/admin/manager, resolves the
      // actual book quantity live inside its own transaction, and applies
      // each line as a delta through apply_stock_movement (the same
      // variant-aware function POS checkout uses) instead of an absolute
      // overwrite.
      const requestedStatus = isApprovedState && hasApprovePermission ? "Approved" : "Draft";

      const lines = itemsToAdjust.map((itemId) => {
        const itemObj = items.find((i) => i.id === itemId);
        const bookQty = getBookStock(itemId);
        const actualQty = actualCounts[itemId] ?? 0;
        const costPrice = unitCosts[itemId] ?? (itemObj ? getUnitCost(itemObj) : 0);
        const rowReason = itemReasons[itemId] || null;

        return {
          item_id: itemId,
          physical_qty: actualQty,
          unit_cost: costPrice,
          reason: rowReason,
        };
      });

      const operationId = globalThis.crypto.randomUUID();
      const { data: result, error } = await supabase.rpc("approve_stock_take", {
        p_operation_id: operationId,
        p_branch_id: selectedBranchId,
        p_adjustment_type: adjustmentType,
        p_notes: globalNotes || `Reconciliation for ${branches.find((b) => b.id === selectedBranchId)?.name}`,
        p_lines: lines,
        p_status: requestedStatus,
      });

      if (error) throw error;
      const finalStatus = result.status as "Draft" | "Approved";

      toastSuccess(
        finalStatus === "Approved"
          ? t("inventory.reconcile_approve_success", "تم اعتماد مستند جرد وتسوية المخزون وتحديث الأرصدة بنجاح!")
          : t("inventory.reconcile_draft_success", "تم حفظ مستند الجرد كمسودة معلقة للمراجعة والموافقة.")
      );

      // Clean up session states
      setActualCounts({});
      setUnitCosts({});
      setItemReasons({});
      setTouchedItems({});
      setGlobalNotes("");
      setShowConfirmModal(false);
      onRefresh(); // Trigger parent data refresh
    } catch (err: any) {
      console.error("Error committing inventory adjustment transaction:", err);
      handleError(err, t("inventory.reconcile_failed", "فشلت عملية حفظ مستند تسوية المخزون."));
    } finally {
      setSubmitting(false);
    }
  };

  // Adjustment type values are stored as the literal English enum text
  // ("Physical Count", "Damage", ...) -- this maps them to their translated
  // label instead of showing that raw value directly (the old
  // `inventory_adj_type.${value}` lookup had no matching translation keys
  // at all, so it always fell back to the raw English text).
  const adjustmentTypeLabel = (value: string) => {
    const map: Record<string, string> = {
      "Physical Count": t("inventory.adjustment_type_count", "جرد فعلي دوري"),
      "Damage": t("inventory.adjustment_type_damage", "شطب وإتلاف مخزون تالف"),
      "Loss": t("inventory.adjustment_type_loss", "تسجيل فقدان وعجز"),
      "Internal Use": t("inventory.adjustment_type_internal", "استهلاك واستخدام داخلي"),
    };
    return map[value] || value;
  };

  // Format currencies beautifully
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat(localeOf(), {
      style: "currency",
      // The shop's money is riyals in every language (was USD in English).
      currency: "SAR",
      minimumFractionDigits: 2,
    }).format(val);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto" id="inventory-reconciliation-module">
      
      {/* Tab Selectors - Optimized, sleek layout with layoutId animations */}
      <div className="flex items-center gap-1 bg-surface-muted p-1 rounded-2xl border border-border/60 w-fit">
        <button
          onClick={() => setActiveSubTab("new_adjustment")}
          className={cn(
            "relative px-4 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer z-10",
            activeSubTab === "new_adjustment"
              ? "text-white font-bold"
              : "text-content-muted hover:text-content"
          )}
        >
          {activeSubTab === "new_adjustment" && (
            <motion.div
              layoutId="activeSubTabIndicator"
              className="absolute inset-0 bg-brand rounded-xl -z-10 shadow-sm"
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
            />
          )}
          <ClipboardList size={15} />
          {t("inventory.tab_new_adjustment", "عملية جرد جديدة")}
        </button>
        <button
          onClick={() => setActiveSubTab("adjustment_history")}
          className={cn(
            "relative px-4 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer z-10",
            activeSubTab === "adjustment_history"
              ? "text-white font-bold"
              : "text-content-muted hover:text-content"
          )}
        >
          {activeSubTab === "adjustment_history" && (
            <motion.div
              layoutId="activeSubTabIndicator"
              className="absolute inset-0 bg-brand rounded-xl -z-10 shadow-sm"
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
            />
          )}
          <Clock size={15} />
          {t("inventory.tab_adjustment_history", "تاريخ حركات الجرد")}
        </button>
      </div>

      {activeSubTab === "new_adjustment" && (
        <div className="space-y-6">
          {isSchemaMissing && (
            <div className="bg-[var(--seen-warning-bg)] border border-warning/20 text-warning p-5 rounded-2xl flex flex-col main-720:flex-row items-start main-720:items-center justify-between gap-4 shadow-sm" id="schema-missing-banner-new">
              <div className="flex gap-3">
                <Database className="text-warning shrink-0 mt-0.5" size={20} />
                <div className="space-y-1">
                  <h4 className="font-black text-sm text-warning">
                    {t("inventory.schema_missing_title", "تنبيه: ميزة جرد وتسوية المخزون بحاجة لتفعيل")}
                  </h4>
                  <p className="text-sm text-warning/80 leading-relaxed max-w-2xl">
                    {t("inventory.schema_missing_desc_merchant", "ميزة جرد وتسوية المخزون بحاجة إلى تفعيل من قبل فريق الإدارة أو الدعم الفني للربط مع قاعدة البيانات الخاصة بمتجرك.")}
                  </p>
                </div>
              </div>
            </div>
          )}
          {/* Header Configuration Panel - Sophisticated Layout */}
          <div className="bg-surface p-5 main-640:p-6 rounded-2xl border border-border/80 shadow-xs space-y-6">
            <div className="flex flex-col main-900:flex-row main-900:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-brand/10 text-brand rounded-xl">
                    <Shield size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-content">
                      {t("inventory.reconciliation_title", "وحدة تسوية وجرد المخزون")}
                    </h3>
                    <p className="text-sm text-content-muted">
                      {t(
                        "inventory.reconciliation_subtitle",
                        "متوافقة تماماً مع معايير IFRS للمحاسبة. اختر الفرع ونوع الجرد ثم قم بمطابقة الكميات الدفترية مع الكميات الفعلية."
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* RBAC Info Indicator - Elegant compact badge style */}
              <div className="flex items-center gap-2.5 bg-surface-muted/60 p-3 rounded-xl border border-border/40 text-sm max-w-md">
                <Lock className="text-brand shrink-0" size={15} />
                <div className="space-y-0.5">
                  <p className="font-bold text-content">
                    {t("inventory.user_role_label", "الدور الحالي:")}{" "}
                    <span className="text-brand font-extrabold bg-brand/10 px-1.5 py-0.5 rounded-md">
                      {String(t(`roles.${currentStaff?.role || "cashier"}`, currentStaff?.role || "Cashier"))}
                    </span>
                  </p>
                  <p className="text-content-muted text-sm leading-tight font-medium">
                    {hasApprovePermission
                      ? t("inventory.has_full_reconcile_rights", "لديك صلاحية الاعتماد المباشر وتحديث المخزون.")
                      : t("inventory.cashier_draft_only", "يمكنك فقط حفظ الجرد كمسودة ليقوم مدير النظام باعتمادها.")}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 main-720:grid-cols-3 gap-5 pt-5 border-t border-border/60">
              {/* Branch Selector */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-content-muted uppercase">
                  {t("inventory.select_branch_label", "1. حدد فرع الجرد المستهدف")}
                </label>
                <SmartSelect
                  value={selectedBranchId}
                  onChange={handleBranchChange}
                  className="rounded-xl px-3.5 py-2.5 text-sm"
                  placeholder={t("inventory.choose_branch_option", "اختر مستودع أو فرع للتسوية...")}
                  options={branches.map((b) => ({
                    value: b.id,
                    label: `${b.name} (${b.type === "warehouse" ? t("inventory.type_warehouse", "مستودع") : t("inventory.type_store", "معرض")})`,
                  }))}
                />
              </div>

              {/* Adjustment Reason Type */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-content-muted uppercase">
                  {t("inventory.adjustment_type_label", "2. غرض التسوية والجرد")}
                </label>
                <SmartSelect
                  value={adjustmentType}
                  onChange={(v) => setAdjustmentType(v as any)}
                  className="rounded-xl px-3.5 py-2.5 text-sm"
                  options={[
                    { value: "Physical Count", label: t("inventory.adjustment_type_count", "جرد فعلي دوري") },
                    { value: "Damage", label: t("inventory.adjustment_type_damage", "شطب وإتلاف مخزون تالف") },
                    { value: "Loss", label: t("inventory.adjustment_type_loss", "تسجيل فقدان وعجز") },
                    { value: "Internal Use", label: t("inventory.adjustment_type_internal", "استهلاك واستخدام داخلي") },
                  ]}
                />
              </div>

              {/* Unique Reference Number Display */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-content-muted uppercase">
                  {t("inventory.reference_number_label", "الرقم المرجعي التلقائي (IFRS)")}
                </label>
                <div className="bg-surface-muted/80 border border-border/80 text-content font-mono px-3.5 py-2.5 rounded-xl font-bold text-sm select-all flex items-center justify-between">
                  <span className="text-brand font-semibold">{computedReferenceNumber}</span>
                  <span className="text-sm bg-brand/15 text-brand px-2 py-0.5 rounded-md font-bold uppercase">
                    {t("inventory.reference_auto", "تلقائي")}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {!selectedBranchId ? (
            <div className="flex flex-col items-center justify-center py-16 bg-surface rounded-2xl border border-dashed border-border text-center space-y-4">
              <div className="p-4 bg-brand/5 rounded-full text-brand animate-pulse">
                <ClipboardList size={36} />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-black text-content">
                  {t("inventory.ready_to_reconcile_title", "بانتظار تحديد الفرع")}
                </h4>
                <p className="text-sm text-content-muted max-w-xs mx-auto leading-relaxed">
                  {t(
                    "inventory.ready_to_reconcile_desc",
                    "يرجى تحديد المستودع أو المعرض الذي ترغب في جرد ومطابقة مخزونه الفعلي للبدء."
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Financial & Count Stats Cards - Elegant flat cards */}
              <div className="grid grid-cols-2 main-900:grid-cols-4 gap-4">
                <div className="bg-surface p-5 rounded-2xl border border-border/80 shadow-xs flex flex-col justify-between">
                  <p className="text-sm font-bold text-content-muted uppercase">
                    {t("inventory.items_modified_in_take", "الأصناف المجرودة حالياً")}
                  </p>
                  <div className="flex items-baseline gap-1.5 mt-2">
                    <span className="text-xl font-black text-content">
                      {sessionStats.touchedCount}
                    </span>
                    <span className="text-sm text-content-muted font-bold">
                      / {items.length} {t("common.products_count", "منتج")}
                    </span>
                  </div>
                </div>

                <div className="bg-surface p-5 rounded-2xl border border-border/80 shadow-xs flex flex-col justify-between">
                  <p className="text-sm font-bold text-content-muted uppercase">
                    {t("inventory.impact_financial_title", "الأثر المالي الصافي (WAC)")}
                  </p>
                  <div
                    className={cn(
                      "flex items-center gap-1 mt-2 font-black text-xl",
                      sessionStats.netFinancialImpact > 0
                        ? "text-success"
                        : sessionStats.netFinancialImpact < 0
                        ? "text-danger"
                        : "text-content-muted"
                    )}
                  >
                    {sessionStats.netFinancialImpact > 0 && <ArrowUpRight size={18} className="shrink-0" />}
                    {sessionStats.netFinancialImpact < 0 && <ArrowDownRight size={18} className="shrink-0" />}
                    <span>{formatCurrency(sessionStats.netFinancialImpact)}</span>
                  </div>
                </div>

                <div className="bg-surface p-5 rounded-2xl border border-border/80 shadow-xs flex flex-col justify-between">
                  <p className="text-sm font-bold text-danger uppercase">
                    {t("inventory.reconcile_deficits", "عدد الأصناف بالعجز")}
                  </p>
                  <div className="flex items-center gap-1.5 mt-2 text-danger">
                    <Minus size={15} />
                    <span className="text-xl font-black">{sessionStats.totalItemsWithDeficit}</span>
                  </div>
                </div>

                <div className="bg-surface p-5 rounded-2xl border border-border/80 shadow-xs flex flex-col justify-between">
                  <p className="text-sm font-bold text-success uppercase">
                    {t("inventory.reconcile_surpluses", "عدد الأصناف بالزيادة")}
                  </p>
                  <div className="flex items-center gap-1.5 mt-2 text-success">
                    <Plus size={15} />
                    <span className="text-xl font-black">{sessionStats.totalItemsWithSurplus}</span>
                  </div>
                </div>
              </div>

              {/* Filters / Search Bar - Pristine Layout */}
              <div className="bg-surface p-4 rounded-2xl border border-border/80 shadow-xs flex flex-col main-720:flex-row items-stretch main-720:items-center justify-between gap-3">
                <div className="flex flex-col main-640:flex-row items-stretch main-640:items-center gap-2.5 flex-1">
                  {/* Search Input */}
                  <IconInput
                    type="text"
                    startIcon={Search}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={t("inventory.search_barcode_sku_placeholder", "البحث باسم الصنف، الباركود، أو رمز الـ SKU...")}
                    containerClassName="flex-1"
                  />

                  {/* Category select filter */}
                  <div className="w-full main-640:w-44">
                    <SmartSelect
                      value={selectedCategory}
                      onChange={setSelectedCategory}
                      className="rounded-xl px-3 py-2 text-sm"
                      options={[
                        { value: "all", label: t("inventory.all_categories", "كل الفئات") },
                        ...categories.map((cat) => ({ value: cat, label: cat })),
                      ]}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSetAllToBook}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold bg-[var(--seen-success-bg)] text-success border border-success/20 hover:bg-success/20 transition-all cursor-pointer"
                  >
                    <CheckCircle2 size={13} />
                    {t("inventory.import_all_current", "تعبئة الدفتري للكل")}
                  </button>
                  {sessionStats.touchedCount > 0 && (
                    <button
                      onClick={handleReset}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold bg-[var(--seen-danger-bg)] text-danger border border-danger/20 hover:bg-danger/20 transition-all cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      {t("inventory.reset_all", "تفريغ المسودة")}
                    </button>
                  )}
                </div>
              </div>

              {itemsWithVariants.length > 0 && (
                <p className="text-sm text-content-muted px-1">
                  {t(
                    "inventory.variants.stock_take_not_supported",
                    "المنتجات ذات السمات غير مدعومة بعد في هذه الشاشة -- عدّل مخزون كل سمة يدوياً من شاشة المخزون."
                  )}
                </p>
              )}

              {/* SMART TABLE FOR PHYSICAL COUNT */}
              <div className="bg-surface rounded-2xl border border-border/80 shadow-xs overflow-hidden">
                {filteredItems.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <AlertTriangle className="text-warning mx-auto" size={32} />
                    <h4 className="text-sm font-black text-content">
                      {t("inventory.no_results_filters", "لم نجد نتائج مطابقة لخيارات الفلترة")}
                    </h4>
                    <p className="text-sm text-content-muted max-w-xs mx-auto">
                      {t("inventory.no_results_filters_desc", "جرب إزالة كلمات البحث أو تغيير فئة الفلتر الحالية.")}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto whitespace-nowrap scrollbar-hide">
                    <table className="w-full text-right min-w-max border-collapse">
                      <thead className="bg-surface-muted text-content-muted text-sm font-extrabold uppercase border-b border-border/60">
                        <tr>
                          <th className="px-5 py-3 text-start">{t("inventory.table_item_name", "المادة / الصنف")}</th>
                          <th className="px-5 py-3 text-start">{t("inventory.table_sku_barcode", "SKU / باركود")}</th>
                          <th className="px-5 py-3 text-center">{t("inventory.table_system_qty", "الكمية الدفترية")}</th>
                          <th className="px-5 py-3 text-center w-48">{t("inventory.table_physical_qty", "الكمية الفعلية (العدّ)")}</th>
                          <th className="px-5 py-3 text-center">{t("inventory.table_variance", "العجز والزيادة")}</th>
                          <th className="px-5 py-3 text-center w-32">{t("inventory.table_unit_cost", "تكلفة الوحدة (WAC)")}</th>
                          <th className="px-5 py-3 text-center">{t("inventory.table_total_variance_cost", "إجمالي التكلفة المهدرة")}</th>
                          <th className="px-5 py-3 w-44">{t("inventory.table_reason", "السبب المباشر")}</th>
                          <th className="px-5 py-3"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {filteredItems.map((item) => {
                          const bookQty = getBookStock(item.id);
                          const isTouched = touchedItems[item.id];
                          const actualQty = isTouched ? actualCounts[item.id] : bookQty;
                          const varianceQty = actualQty - bookQty;
                          const unitCostVal = unitCosts[item.id] ?? getUnitCost(item);
                          const totalVarianceCost = varianceQty * unitCostVal;
                          const reasonVal = itemReasons[item.id] || "";

                          return (
                            <tr
                              key={item.id}
                              className={cn(
                                "hover:bg-surface-muted/40 transition-all relative",
                                isTouched && "bg-brand/[0.02]"
                              )}
                            >
                              {/* Product Info */}
                              <td className="px-5 py-3.5 text-start">
                                <div className="flex items-center gap-3">
                                  {item.mainImage ? (
                                    <img
                                      src={item.mainImage}
                                      alt={item.name}
                                      referrerPolicy="no-referrer"
                                      className="w-9 h-9 rounded-lg object-cover border border-border/80 shrink-0"
                                    />
                                  ) : (
                                    <div className="w-9 h-9 bg-brand/10 text-brand rounded-lg flex items-center justify-center shrink-0 font-extrabold text-sm">
                                      {item.name.charAt(0)}
                                    </div>
                                  )}
                                  <div className="space-y-0.5">
                                    <p className="font-bold text-content text-sm leading-tight">{item.name}</p>
                                    <p className="text-sm text-content-muted font-semibold uppercase">
                                      {t(`category.${item.category}`, item.category)}
                                    </p>
                                  </div>
                                </div>
                              </td>

                              {/* SKU & Barcode */}
                              <td className="px-5 py-3.5 text-start">
                                <p className="text-sm font-mono font-semibold text-content">{item.sku || "—"}</p>
                                {item.barcode && (
                                  <p className="text-sm font-mono text-content-muted font-medium mt-0.5">{item.barcode}</p>
                                )}
                              </td>

                              {/* System Book Stock */}
                              <td className="px-5 py-3.5 text-center text-sm font-bold text-content-muted">
                                {bookQty}{" "}
                                <span className="text-sm font-medium opacity-80">
                                  {t(`units.${item.baseUnit || "piece"}`, item.baseUnit || "Pcs")}
                                </span>
                              </td>

                              {/* Actual physical counts */}
                              <td className="px-5 py-3.5 text-center w-48">
                                <div className="flex items-center justify-center gap-1 mx-auto max-w-[125px]">
                                  <button aria-label="-1"
                                    type="button"
                                    onClick={() => handleAdjustCount(item.id, false)}
                                    className="p-1 bg-surface hover:bg-surface-muted text-content-muted border border-border rounded-lg transition-all"
                                  >
                                    <Minus size={11} />
                                  </button>
                                  <input
                                    type="text"
                                    value={isTouched ? actualCounts[item.id] : ""}
                                    onChange={(e) => handleActualStockChange(item.id, e.target.value)}
                                    placeholder={bookQty.toString()}
                                    className="w-12 bg-surface text-center text-content border border-border py-1 rounded-lg font-bold text-sm outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand"
                                  />
                                  <button aria-label="+1"
                                    type="button"
                                    onClick={() => handleAdjustCount(item.id, true)}
                                    className="p-1 bg-surface hover:bg-surface-muted text-content-muted border border-border rounded-lg transition-all"
                                  >
                                    <Plus size={11} />
                                  </button>
                                </div>
                              </td>

                              {/* Dynamic Variance calculation */}
                              <td className="px-5 py-3.5 text-center">
                                <span
                                  className={cn(
                                    "inline-flex items-center px-2 py-0.5 rounded-full text-sm font-bold",
                                    varianceQty > 0
                                      ? "text-success bg-[var(--seen-success-bg)]"
                                      : varianceQty < 0
                                      ? "text-danger bg-[var(--seen-danger-bg)]"
                                      : "text-content-muted bg-surface-muted"
                                  )}
                                >
                                  {varianceQty > 0 ? `+${varianceQty}` : varianceQty}
                                </span>
                              </td>

                              {/* Unit Cost input (WAC) */}
                              <td className="px-5 py-3.5 text-center w-32">
                                <div className="relative">
                                  <input
                                    type="text"
                                    value={unitCosts[item.id] !== undefined ? unitCosts[item.id] : ""}
                                    onChange={(e) => handleCostChange(item.id, e.target.value)}
                                    placeholder={getUnitCost(item).toString()}
                                    className="w-full bg-surface text-center text-content border border-border py-1 rounded-lg text-sm font-bold outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand"
                                  />
                                </div>
                              </td>

                              {/* Total Variance Cost */}
                              <td className="px-5 py-3.5 text-center font-bold text-sm">
                                <span
                                  className={cn(
                                    varianceQty > 0
                                      ? "text-success"
                                      : varianceQty < 0
                                      ? "text-danger"
                                      : "text-content-muted"
                                  )}
                                >
                                  {formatCurrency(totalVarianceCost)}
                                </span>
                              </td>

                              {/* Row specific reason */}
                              <td className="px-5 py-3.5 w-44">
                                <input
                                  type="text"
                                  value={reasonVal}
                                  onChange={(e) => handleItemReasonChange(item.id, e.target.value)}
                                  placeholder={t("inventory.reason_placeholder", "إتلاف، كسر، فقد...")}
                                  className="w-full bg-surface text-content border border-border px-2.5 py-1 rounded-lg text-sm font-semibold outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand"
                                />
                              </td>

                              {/* Fast match button */}
                              <td className="px-5 py-3.5 text-end">
                                {!isTouched && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyBookStock(item)}
                                    className="text-sm font-bold text-brand hover:underline cursor-pointer"
                                  >
                                    {t("inventory.start_take_btn", "بدء العدّ")}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Notes & Submission Panel */}
              {sessionStats.touchedCount > 0 && (
                <div className="bg-surface p-5 main-640:p-6 rounded-2xl border border-border/80 shadow-xs space-y-5">
                  <div className="space-y-1.5">
                    <h4 className="text-sm font-black text-content">
                      {t("inventory.global_notes_label", "ملاحظات وتبرير عام للمستند")}
                    </h4>
                    <textarea
                      value={globalNotes}
                      onChange={(e) => setGlobalNotes(e.target.value)}
                      placeholder={t(
                        "inventory.global_notes_placeholder",
                        "اكتب هنا تفاصيل الجرد، مثلاً: جرد ربع سنوي لشهر أغسطس، تم استبعاد الأقمشة التالفة وتسوية الرصيد تلقائياً."
                      )}
                      rows={2.5}
                      className="w-full bg-surface text-content border border-border p-3 rounded-xl text-sm outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand"
                    />
                  </div>

                  <div className="flex flex-col main-720:flex-row main-720:items-center justify-between gap-5 pt-4 border-t border-border/60">
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-content flex items-center gap-1.5">
                        <Check size={16} className="text-success" />
                        {t("inventory.ready_to_commit_take", "مستند الجرد جاهز للتأكيد والاعتماد")}
                      </p>
                      <p className="text-sm text-content-muted leading-relaxed max-w-xl font-medium">
                        {hasApprovePermission
                          ? t("inventory.admin_submit_hint", "بصفتك مديراً، يمكنك اعتماد الجرد لتحديث كمية المستودعات ومستندات الأرصدة فوراً.")
                          : t("inventory.cashier_submit_hint", "بصفتك صرافاً، سيتم حفظ هذه كمسودة معلقة للمراجعة والموافقة من قبل الإدارة.")}
                      </p>
                    </div>

                    <div className="flex flex-col main-640:flex-row items-center gap-3 w-full main-720:w-auto shrink-0">
                      {/* Admin Toggle for Draft vs Direct Approval */}
                      {hasApprovePermission && (
                        <div className="flex items-center gap-3 bg-surface-muted px-3 py-1.5 rounded-xl border border-border/80 w-full main-640:w-auto justify-between">
                          <span className="text-sm font-bold text-content whitespace-nowrap">
                            {t("inventory.approve_immediately", "اعتماد فوري")}
                          </span>
                          <button role="switch" aria-checked={isApprovedState} aria-label={t("inventory.approve_immediately", "اعتماد فوري")}
                            type="button"
                            onClick={() => setIsApprovedState(!isApprovedState)}
                            className={cn(
                              "w-11 h-6 rounded-full p-0.5 transition-all duration-300 relative focus:outline-none cursor-pointer",
                              isApprovedState ? "bg-brand" : "bg-border"
                            )}
                          >
                            <div
                              className={cn(
                                "w-5 h-5 rounded-full bg-white shadow-sm transition-all duration-300 absolute top-0.5",
                                isApprovedState ? (isRtl ? "right-5.5" : "left-5.5") : (isRtl ? "right-0.5" : "left-0.5")
                              )}
                            />
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowConfirmModal(true)}
                        className="w-full main-640:w-auto flex items-center justify-center gap-2 bg-brand text-white px-6 py-2.5 rounded-xl font-bold text-sm hover:opacity-90 transition-all cursor-pointer shadow-sm shadow-brand/10 shrink-0"
                      >
                        <Save size={15} />
                        {isApprovedState && hasApprovePermission
                          ? t("inventory.submit_reconciliation_approve", "اعتماد وإقفال الجرد")
                          : t("inventory.submit_reconciliation_draft", "حفظ المسودة")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeSubTab === "adjustment_history" && (
        <div className="space-y-6">
          {isSchemaMissing && (
            <div className="bg-[var(--seen-warning-bg)] border border-warning/20 text-warning p-5 rounded-2xl flex flex-col main-720:flex-row items-start main-720:items-center justify-between gap-4 shadow-sm" id="schema-missing-banner-history">
              <div className="flex gap-3">
                <Database className="text-warning shrink-0 mt-0.5" size={20} />
                <div className="space-y-1">
                  <h4 className="font-black text-sm text-warning">
                    {t("inventory.schema_missing_title", "تنبيه: ميزة جرد وتسوية المخزون بحاجة لتفعيل")}
                  </h4>
                  <p className="text-sm text-warning/80 leading-relaxed max-w-2xl">
                    {t("inventory.schema_missing_desc_merchant", "ميزة جرد وتسوية المخزون بحاجة إلى تفعيل من قبل فريق الإدارة أو الدعم الفني للربط مع قاعدة البيانات الخاصة بمتجرك.")}
                  </p>
                </div>
              </div>
            </div>
          )}
          
          <div className="grid grid-cols-1 main-900:grid-cols-12 gap-5">
          
          {/* History List Header & Table - Structured cleanly */}
          <div className="main-900:col-span-7 bg-surface p-5 main-640:p-6 rounded-2xl border border-border/80 shadow-xs space-y-4">
            <h3 className="text-base font-black text-content flex items-center gap-2">
              <Clock className="text-brand" size={18} />
              {t("inventory.past_reconciles_list", "سجل مستندات جرد المخزون")}
            </h3>

            {historyLoading ? (
              <div className="flex items-center justify-center py-16">
                <Clock className="animate-spin text-brand" size={24} />
              </div>
            ) : history.length === 0 ? (
              <div className="text-center py-12 space-y-2">
                <FileText className="text-content-muted mx-auto" size={28} />
                <h4 className="text-sm font-black text-content">
                  {t("inventory.no_history_records", "لا توجد مستندات جرد مسجلة بعد")}
                </h4>
                <p className="text-sm text-content-muted max-w-xs mx-auto">
                  {t("inventory.no_history_records_desc", "ستظهر هنا كافة حركات الجرد والمسودات بمجرد إنشائها.")}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto whitespace-nowrap scrollbar-hide">
                <table className="w-full text-right min-w-max border-collapse">
                  <thead className="bg-surface-muted text-content-muted text-sm font-extrabold uppercase border-b border-border/60">
                    <tr>
                      <th className="px-4 py-2.5 text-start">{t("inventory.history_ref", "الرقم المرجعي")}</th>
                      <th className="px-4 py-2.5 text-start">{t("inventory.history_branch", "الفرع / المستودع")}</th>
                      <th className="px-4 py-2.5 text-start">{t("inventory.history_type", "نوع الحركة")}</th>
                      <th className="px-4 py-2.5 text-center">{t("inventory.history_status", "الحالة")}</th>
                      <th className="px-4 py-2.5 text-start">{t("inventory.history_date", "التاريخ والوقت")}</th>
                      <th className="px-4 py-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {history.map((record) => {
                      const branch = branches.find((b) => b.id === record.branch_id);
                      return (
                        <tr
                          key={record.id}
                          className={cn(
                            "hover:bg-surface-muted/40 transition-colors group cursor-pointer",
                            selectedHistoryItem?.id === record.id && "bg-brand/[0.03]"
                          )}
                          onClick={() => fetchAdjustmentDetails(record)}
                        >
                          <td className="px-4 py-3 text-start font-mono font-bold text-sm text-brand">
                            {record.reference_number}
                          </td>
                          <td className="px-4 py-3 text-start text-sm font-semibold text-content">
                            {branch?.name || t("common.unknown")}
                          </td>
                          <td className="px-4 py-3 text-start text-sm font-medium text-content-muted">
                            {adjustmentTypeLabel(record.adjustment_type)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={cn(
                                "inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold",
                                record.status === "Approved"
                                  ? "bg-[var(--seen-success-bg)] text-success"
                                  : record.status === "Draft"
                                  ? "bg-[var(--seen-warning-bg)] text-warning"
                                  : "bg-[var(--seen-danger-bg)] text-danger"
                              )}
                            >
                              {record.status === "Approved"
                                ? t("inventory.status_approved", "معتمد")
                                : record.status === "Draft"
                                ? t("inventory.status_draft", "مسودة")
                                : t("inventory.status_cancelled", "ملغي")}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-start text-sm text-content-muted">
                            {new Date(record.created_at).toLocaleString(localeOf(), {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="px-4 py-3 text-end">
                            <Eye size={13} className="text-content-muted group-hover:text-brand transition-colors" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Details / Audit Viewer - Styled like an elegant statement */}
          <div className="main-900:col-span-5 bg-surface p-5 main-640:p-6 rounded-2xl border border-border/80 shadow-xs space-y-4">
            <h3 className="text-base font-black text-content flex items-center gap-2">
              <FileText className="text-brand" size={18} />
              {t("inventory.audit_details_title", "تفاصيل مستند المراجعة")}
            </h3>

            {!selectedHistoryItem ? (
              <div className="text-center py-20 border border-dashed border-border/80 rounded-xl bg-surface-muted/40 flex flex-col items-center justify-center p-5 space-y-3">
                <div className="p-3 bg-brand/5 rounded-full text-brand/80">
                  <ClipboardList size={24} />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-black text-content">
                    {t("inventory.select_record_to_view", "بانتظار تحديد مستند")}
                  </h4>
                  <p className="text-sm text-content-muted max-w-[200px] mx-auto leading-relaxed">
                    {t("inventory.select_record_desc", "اضغط على أي مستند تسوية من القائمة المقابلة لعرض تفاصيل المواد والتحقق المالي.")}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                
                {/* Header Metadata - Receipt Style */}
                <div className="bg-surface-muted/60 p-4 rounded-xl border border-border/60 text-sm space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-content-muted">{t("inventory.history_ref_label", "الرقم المرجعي:")}</span>
                    <span className="font-mono font-bold text-brand bg-brand/10 px-2 py-0.5 rounded-md">{selectedHistoryItem.reference_number}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-content-muted">{t("inventory.history_status_label", "حالة المستند:")}</span>
                    <span
                      className={cn(
                        "font-extrabold px-1.5 py-0.5 rounded-md text-sm",
                        selectedHistoryItem.status === "Approved"
                          ? "bg-[var(--seen-success-bg)] text-success"
                          : "bg-[var(--seen-warning-bg)] text-warning"
                      )}
                    >
                      {selectedHistoryItem.status === "Approved"
                        ? t("inventory.status_approved", "معتمد")
                        : selectedHistoryItem.status === "Draft"
                        ? t("inventory.status_draft", "مسودة")
                        : t("inventory.status_cancelled", "ملغي")}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-content-muted">{t("inventory.history_creator", "مسؤول الجرد:")}</span>
                    <span className="font-bold text-content">{selectedHistoryItem.created_by_name || "—"}</span>
                  </div>
                  {selectedHistoryItem.approved_by_name && (
                    <div className="flex justify-between items-center">
                      <span className="text-content-muted">{t("inventory.history_approver", "المشرف المعتمد:")}</span>
                      <span className="font-bold text-success">{selectedHistoryItem.approved_by_name}</span>
                    </div>
                  )}
                  {selectedHistoryItem.notes && (
                    <div className="pt-2 border-t border-border/40">
                      <span className="text-content-muted block mb-1 font-semibold">{t("common.notes", "الملاحظات:")}</span>
                      <p className="text-content font-medium italic">"{selectedHistoryItem.notes}"</p>
                    </div>
                  )}
                </div>

                {/* P4 (OPERATIONS-11): a draft is approved against today's stock. */}
                {selectedHistoryItem.status === "Draft" && hasApprovePermission && (
                  <button
                    type="button"
                    disabled={approvingDraft}
                    onClick={() => void approveDraft(selectedHistoryItem.id)}
                    className="w-full min-h-11 rounded-xl bg-success text-white font-bold text-sm disabled:opacity-50"
                  >
                    {t("inventory.approve_draft", "اعتماد الجرد")}
                  </button>
                )}

                {/* Details Table */}
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-content-muted uppercase">
                    {t("inventory.adjusted_items_table_title", "الأصناف والتسويات المدرجة")}
                  </h4>

                  {detailsLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Clock className="animate-spin text-brand" size={20} />
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1 scrollbar-hide">
                      {historyItemDetails.map((detail) => {
                        const isLoss = detail.variance_qty < 0;
                        return (
                          <div
                            key={detail.id}
                            className="bg-surface border border-border/80 p-3 rounded-xl flex items-center justify-between gap-3 shadow-xs"
                          >
                            <div className="space-y-0.5">
                              <p className="text-sm font-extrabold text-content">{detail.product_name}</p>
                              <div className="flex items-center gap-1.5 text-sm text-content-muted font-semibold">
                                <span>{t("inventory.details_book_prefix", "دفتري:")} {detail.system_qty}</span>
                                <span>•</span>
                                <span>{t("inventory.details_actual_prefix", "فعلي:")} {detail.physical_qty}</span>
                              </div>
                              {detail.reason && (
                                <p className="text-sm text-brand font-medium mt-1">
                                  {t("common.reason", "السبب:")} {detail.reason}
                                </p>
                              )}
                            </div>

                            <div className="text-end space-y-0.5 shrink-0">
                              <span
                                className={cn(
                                  "inline-flex px-1.5 py-0.5 rounded-md text-sm font-bold",
                                  isLoss ? "bg-[var(--seen-danger-bg)] text-danger" : "bg-[var(--seen-success-bg)] text-success"
                                )}
                              >
                                {detail.variance_qty > 0 ? `+${detail.variance_qty}` : detail.variance_qty}
                              </span>
                              <p className="text-sm font-bold text-content">
                                {formatCurrency(detail.total_variance_cost)}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* CONFIRMATION DIALOG MODAL */}
      <AnimatePresence>
        {showConfirmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowConfirmModal(false)}
              className="absolute inset-0 bg-neutral-900/40 backdrop-blur-xs"
            />

            {/* Modal Box */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-surface w-full max-w-md p-5 main-640:p-6 rounded-2xl border border-border shadow-xl space-y-5 z-10 relative"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-0.5">
                  <h3 className="text-base font-black text-content">
                    {t("inventory.confirm_title", "تأكيد مستند الجرد والتسوية")}
                  </h3>
                  <p className="text-sm text-content-muted">
                    {t("inventory.confirm_desc", "متوافق مع معايير IFRS. يرجى المراجعة بعناية قبل المتابعة.")}
                  </p>
                </div>
                <button aria-label={t('common.close')}
                  type="button"
                  onClick={() => setShowConfirmModal(false)}
                  className="p-1.5 bg-surface-muted hover:bg-border/60 rounded-lg text-content-muted"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="bg-surface-muted/60 p-4 rounded-xl border border-border/60 space-y-2.5 text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-content-muted">{t("inventory.confirm_branch", "الفرع المستهدف:")}</span>
                  <span className="font-bold text-content">
                    {branches.find((b) => b.id === selectedBranchId)?.name}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-content-muted">{t("inventory.confirm_type", "نوع الحركة:")}</span>
                  <span className="font-bold text-content">
                    {adjustmentTypeLabel(adjustmentType)}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-content-muted">{t("inventory.confirm_items_count", "عدد المواد المعدلة:")}</span>
                  <span className="font-bold text-content">{sessionStats.touchedCount}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-content-muted">{t("inventory.confirm_impact", "الأثر المالي المالي الصافي:")}</span>
                  <span
                    className={cn(
                      "font-black",
                      sessionStats.netFinancialImpact >= 0 ? "text-success" : "text-danger"
                    )}
                  >
                    {formatCurrency(sessionStats.netFinancialImpact)}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-content-muted">{t("inventory.confirm_status", "حالة الحفظ المستهدفة:")}</span>
                  <span
                    className={cn(
                      "font-bold px-1.5 py-0.5 rounded-md text-sm",
                      isApprovedState && hasApprovePermission
                        ? "bg-[var(--seen-success-bg)] text-success"
                        : "bg-[var(--seen-warning-bg)] text-warning"
                    )}
                  >
                    {isApprovedState && hasApprovePermission ? t("inventory.confirm_status_approved") : t("inventory.confirm_status_draft")}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(false)}
                  disabled={submitting}
                  className="flex-1 bg-surface-muted hover:bg-border/60 text-content-muted py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer"
                >
                  {t("common.cancel", "إلغاء")}
                </button>
                <button
                  type="button"
                  onClick={handleCommitReconciliation}
                  disabled={submitting}
                  className="flex-1 bg-brand hover:opacity-90 text-white py-2.5 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-1.5 shadow-sm shadow-brand/10 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <CheckCircle2 size={15} />
                  )}
                  {isApprovedState && hasApprovePermission
                    ? t("inventory.confirm_and_close", "اعتماد وتطبيق فوري")
                    : t("inventory.confirm_and_draft", "تأكيد كمسودة")}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
