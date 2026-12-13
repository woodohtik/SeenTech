import { useDialogBehavior } from '../ui/DialogFrame';
import React, { useState, useEffect, useMemo, useRef } from "react";
import { Plus, X } from "lucide-react";
import { supabase } from "../../lib/supabase/client";
import { useTranslation } from "react-i18next";
import { useDirection } from "../../lib/direction";
import { motion } from "motion/react";
import { cn } from "../../lib/utils";
import { useToast } from "../../contexts/ToastContext";
import { encodeInventoryDescription } from "../../utils/b2bHelper";
import { useRouter } from "../../hooks/useRouter";
import { useVerticalConfig } from "../../hooks/useVerticalConfig";
import { mapCategoryKeyToLegacyCategory } from "../../services/verticalService";
import { useTenantCategoryPicker } from "../../hooks/useTenantCategoryPicker";
import { LEGACY_INVENTORY_CATEGORY_SEED } from "../../services/categoryService";
import ProductFormFields, { isFabricCategory, needsRollContent, resolveUnitColumns, unitFieldsFromItem } from "./ProductFormFields";
import ProductVariantsSection from "./ProductVariantsSection";
import { generateSKU } from './generateSKU';

const EditItemModal = ({ onClose, tenantId, item, branches, variantCan }: any) => {
  const router = useRouter();
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { formError, success: toastSuccess, handleError } = useToast();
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
      formError(t("inventory.missing_fields_prompt", { fields: missing.join(t("common.list_separator")) }));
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

          <ProductVariantsSection tenantId={tenantId} itemId={item.id} branches={branches} baseSku={item.sku} basePrice={Number(item.pricePerUnit) || 0} can={variantCan} />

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

export default EditItemModal;
