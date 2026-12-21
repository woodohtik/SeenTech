import { useDialogBehavior } from '../ui/DialogFrame';
import React, { useState, useEffect, useRef } from "react";
import { History, X } from "lucide-react";
import { supabase } from "../../lib/supabase/client";
import { ProductVariant, Branch } from "../../types";
import { useStaff } from "../../contexts/StaffContext";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { cn } from "../../lib/utils";
import { SmartSelect } from "../ui/SmartSelect";
import { useToast } from "../../contexts/ToastContext";
import { adjustStock } from "../../services/inventoryService";
import { useRouter } from "../../hooks/useRouter";
import { ContentUnit, contentToMeters, safeRound } from "../../utils/fabricUomConverter";
import { needsRollContent, unitFieldsFromItem } from "./ProductFormFields";
import { listVariants } from "../../services/variantService";
import { NumberField } from '../ui/NumberField';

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
              {/* A NumberField: 0 is the grey placeholder, and a minus still takes stock out. */}
              <NumberField
                id="stock-adjust-quantity-add"
                kind="quantity"
                negative
                required
                autoFocus
                value={addQuantity}
                onValueChange={(n) => setAddQuantity(n ?? 0)}
                className="w-full px-4 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-success/20 focus:border-success font-black text-xl text-content"
              />
              {isMeterStock && addUnit === "roll" && (
                <div className="space-y-2 pt-1">
                  <label htmlFor="stock-adjust-roll-content" className="text-sm font-black text-content-muted uppercase ml-1">
                    {t("inventory.roll_content_this_shipment")}
                  </label>
                  <div className="flex gap-2">
                    <NumberField
                      id="stock-adjust-roll-content"
                      kind="quantity"
                      required
                      value={rollContent}
                      onValueChange={(n) => setRollContent(n ?? 0)}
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
              <NumberField
                id="stock-adjust-quantity-new"
                kind="quantity"
                keepZero
                required
                autoFocus
                value={newQuantity}
                onValueChange={(n) => setNewQuantity(n ?? 0)}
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

export default StockAdjustmentModal;
