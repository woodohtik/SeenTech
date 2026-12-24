/**
 * Salem's draft as the add screen's form (seen-salem-actions-inventory-task.md, phase 3): the card saves
 * it with createInventoryItem, and «عدّل» opens AddItemModal filled with it.
 */
import { defaultItemForm, type ItemForm } from '../../../services/inventoryCreate';
import type { InventoryDraft } from '../../../shared/inventoryDraft';
import type { CategoryInfo } from './useInventoryActionContext';

/** The shop's category for the kind: its first length category for a fabric, its first other one for a product. */
export function categoryForKind(kind: InventoryDraft['kind'], categories: CategoryInfo[]): string {
  const isLength = (c: CategoryInfo) => c.measure_kind === 'length';
  if (kind === 'fabric') return categories.find(isLength)?.category_key ?? 'fabric';
  return categories.find((c) => !isLength(c) && c.category_key !== 'fabric')?.category_key ?? 'ready_made';
}

export function draftToItemForm(draft: InventoryDraft, categories: CategoryInfo[]): ItemForm {
  const form = defaultItemForm();
  return {
    ...form,
    name: draft.name,
    category: categoryForKind(draft.kind, categories),
    unit: draft.unit,
    rollContent: draft.rollContent ?? form.rollContent,
    contentUnit: draft.contentUnit ?? form.contentUnit,
    fabricWidthCm: draft.fabricWidthCm ?? form.fabricWidthCm,
    pricePerUnit: draft.pricePerUnit ?? form.pricePerUnit,
    costPrice: draft.costPrice ?? form.costPrice,
    wholesalePrice: draft.wholesalePrice ?? form.wholesalePrice,
    taxType: draft.taxType,
    minThreshold: draft.minThreshold,
    sku: draft.sku ?? '',
    barcode: draft.barcode ?? '',
    description: draft.description ?? '',
    supplierId: draft.supplierId ?? '',
    openingBalance: draft.openingQuantity ?? 0,
  };
}
