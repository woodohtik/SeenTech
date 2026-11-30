import { useDialogBehavior } from '../ui/DialogFrame';
import React, { useState, useRef } from "react";
import { ArrowRightLeft, X } from "lucide-react";
import { supabase } from "../../lib/supabase/client";
import { useAuth } from "../../contexts/AuthContext";
import { InventoryItem, Branch } from "../../types";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { SmartSelect } from "../ui/SmartSelect";
import { useToast } from "../../contexts/ToastContext";
import { useRouter } from "../../hooks/useRouter";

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

export default StockTransferModal;
