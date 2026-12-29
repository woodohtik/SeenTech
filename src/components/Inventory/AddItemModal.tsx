import { ProductKindChoice } from './ProductKindChoice';
import { productStartFor } from './productStart';
import { useSuppliersList } from './useSuppliersList';
import { sellsReadyMadeOnly } from '../../services/verticalService';
import { useDialogBehavior } from '../ui/DialogFrame';
import { VariantOpeningBalance, variantOpeningQuantities, type VariantOpeningState } from './VariantOpeningBalance';
import { priceOverrideFor } from '../../utils/variantRows';
import { generateInternalBarcode } from '../../lib/barcode';
import { openingBaseQuantity } from '../../utils/openingBalance';
import React, { useState, useEffect, useMemo, useRef } from "react";
import { Plus, X } from "lucide-react";
import { supabase } from "../../lib/supabase/client";
import { useStaff } from "../../contexts/StaffContext";
import { useTranslation } from "react-i18next";
import { useDirection } from "../../lib/direction";
import { motion } from "motion/react";
import { cn } from "../../lib/utils";
import { useToast } from "../../contexts/ToastContext";
import { useRouter } from "../../hooks/useRouter";
import { useVerticalConfig } from "../../hooks/useVerticalConfig";
import { useTenantCategoryPicker } from "../../hooks/useTenantCategoryPicker";
import { LEGACY_INVENTORY_CATEGORY_SEED } from "../../services/categoryService";
import ProductFormFields, { needsRollContent } from "./ProductFormFields";
import { createVariant } from "../../services/variantService";
import VariantAttributeBuilder, { type GeneratedRow } from "./VariantAttributeBuilder";
import { createInventoryItem, defaultItemForm } from '../../services/inventoryCreate';

const AddItemModal = ({ onClose, tenantId, branches, initialForm, onSaved }: any) => { // initialForm/onSaved: Salem's «عدّل»
  const router = useRouter();
  const { t } = useTranslation();
  const { dir } = useDirection();
  const { currentStaff } = useStaff();
  const { error: toastError, formError, success: toastSuccess, handleError } = useToast();
  const { inventoryCategories, isLegacyVertical, vertical, capabilities } = useVerticalConfig();
  // A ready-made shop starts on a piece with its size and colour (seen-ready-made-vertical-task.md, phase 2 item 2).
  const start = useMemo(() => productStartFor(capabilities, inventoryCategories), [capabilities, inventoryCategories]);
  const categorySeed = useMemo(
    () =>
      isLegacyVertical
        ? LEGACY_INVENTORY_CATEGORY_SEED
        : inventoryCategories.map((c: any) => ({ category_key: c.category_key, label_ar: c.label_ar, measure_kind: c.measure_kind })),
    [isLegacyVertical, inventoryCategories]
  );
  const categoryPicker = useTenantCategoryPicker(tenantId, "inventory", categorySeed);
  const suppliersList = useSuppliersList(tenantId);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  // «متقدم»: the attribute builder in this modal; the rows wait in pendingVariantRows
  // until the base item exists, and handleAdd saves them in the same submit.
  const [productMode, setProductMode] = useState<"simple" | "advanced">(() => (initialForm ? "simple" : start.mode));
  const [pendingVariantRows, setPendingVariantRows] = useState<GeneratedRow[]>([]);
  // seen-product-variants-barcode-po-price-task.md, phase 3: how the opening
  // balance goes on the variants -- the same for each (default) or shared.
  const [variantOpening, setVariantOpening] = useState<VariantOpeningState>({ mode: 'same', pinned: {} });
  const [formData, setFormData] = useState(() => (initialForm as ReturnType<typeof defaultItemForm> | undefined) ?? { ...defaultItemForm(), ...start.form });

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
      formError(t("inventory.missing_fields_prompt", { fields: missing.join(t("common.list_separator")) }));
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
      const openingOnVariants = productMode === "advanced" && variantRowsToSave.length > 0;
      const { item, openingSaved } = await createInventoryItem(supabase, formData, { tenantId, branches, currentStaff, openingOnVariants, readyMade: sellsReadyMadeOnly(capabilities) });
      if (!openingSaved) toastError(t('inventory.opening_balance_not_saved'));
      const mainBranch = branches.find((b: any) => b.is_main) || branches[0];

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

      onSaved?.(item); onClose();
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

          {start.kindChoice && <ProductKindChoice category={formData.category} onChoose={(c) => setFormData((f: typeof formData) => ({ ...f, category: c, ...(c === 'fabric' ? { unit: 'roll' } : { unit: 'piece', conversionRate: 1 }) }))} />}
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
              startAttributes={start.attributes.map((a) => t(`inventory.variants.attribute_${a}`))}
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

export default AddItemModal;
