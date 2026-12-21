import { useDialogBehavior } from '../ui/DialogFrame';
import React, { useState, useEffect, useRef } from "react";
import { X, Scale } from "lucide-react";
import { supabase } from "../../lib/supabase/client";
import { Branch } from "../../types";
import { useStaff } from "../../contexts/StaffContext";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { cn } from "../../lib/utils";
import { SmartSelect } from "../ui/SmartSelect";
import { useToast } from "../../contexts/ToastContext";
import { useRouter } from "../../hooks/useRouter";
import { NumberField } from '../ui/NumberField';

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
            <NumberField
              id="manual-conversion-qty"
              required
              kind="quantity"
              value={qty === "" ? null : qty}
              onValueChange={(n) => setQty(n === null ? "" : n)}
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

export default ManualConversionModal;
