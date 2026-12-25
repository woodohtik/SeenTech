/** The import screen's texts for Salem's import (seen-salem-actions-inventory-task.md, phase 4). */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PRODUCT_IMPORT_COLUMN_FIELDS } from '../../../utils/productImport';

/** The import screen's own header names, in this language, beside its built-in aliases. */
export function useImportReasons() {
  const { t } = useTranslation();
  return useMemo(() => ({
    aliases: Object.fromEntries(PRODUCT_IMPORT_COLUMN_FIELDS.map((f) => [f, t(`inventory.bulk_import_template_col_${f.replace(/([A-Z])/g, '_$1').toLowerCase()}`)])),
    reasons: {
      invalid: t('inventory.bulk_import_row_invalid'),
      duplicateSku: t('inventory.bulk_import_row_duplicate_sku'),
      duplicateBarcode: t('inventory.bulk_import_row_duplicate_barcode'),
      unknownCategory: t('inventory.bulk_import_row_unknown_category'),
      unknownUnit: t('inventory.bulk_import_row_unknown_unit'),
      unknownTaxType: t('inventory.bulk_import_row_unknown_tax_type'),
    },
  }), [t]);
}
