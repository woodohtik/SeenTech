import React, { useState, useMemo } from "react";
import * as XLSX from "xlsx";
import { AlertCircle, Download, CheckCircle2, X, Upload } from "lucide-react";
import { supabase } from "../../lib/supabase/client";
import { InventoryItem, Branch } from "../../types";
import { useTranslation } from "react-i18next";
import { useDirection } from "../../lib/direction";
import { motion } from "motion/react";
import { cn } from "../../lib/utils";
import { useToast } from "../../contexts/ToastContext";
import { useVerticalConfig } from "../../hooks/useVerticalConfig";
import { PRODUCT_IMPORT_COLUMN_FIELDS, ProductImportField, mapProductImportHeaders, parseProductImportRows, writeProductImportRows } from "../../utils/productImport";
import { useTenantCategoryPicker } from "../../hooks/useTenantCategoryPicker";
import { LEGACY_INVENTORY_CATEGORY_SEED } from "../../services/categoryService";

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

export type { ProductImportRowView };
export default ProductImportModal;
