/**
 * What Salem's inventory cards need from the app to save the way the inventory screen does
 * (seen-salem-actions-inventory-task.md, phase 3): the shop, the employee, the shop's item categories
 * (as AddItemModal builds them), its branches and its taken SKUs/barcodes -- all read with the
 * employee's own session.
 */
import { useMemo } from 'react';
import { supabase } from '../../../lib/supabase/client';
import { useAuth } from '../../../contexts/AuthContext';
import { useStaff } from '../../../contexts/StaffContext';
import { useVerticalConfig } from '../../../hooks/useVerticalConfig';
import { useTenantCategoryPicker } from '../../../hooks/useTenantCategoryPicker';
import { LEGACY_INVENTORY_CATEGORY_SEED } from '../../../services/categoryService';

export interface CategoryInfo { category_key: string; label_ar?: string; measure_kind?: string | null }

export function useInventoryActionContext() {
  const { tenantId } = useAuth();
  const { currentStaff } = useStaff();
  const { inventoryCategories, isLegacyVertical } = useVerticalConfig();
  // The same category list as AddItemModal.
  const categorySeed: CategoryInfo[] = useMemo(
    () => (isLegacyVertical
      ? LEGACY_INVENTORY_CATEGORY_SEED
      : inventoryCategories.map((c: any) => ({ category_key: c.category_key, label_ar: c.label_ar, measure_kind: c.measure_kind }))),
    [isLegacyVertical, inventoryCategories],
  );
  const picker = useTenantCategoryPicker(tenantId || '', 'inventory', categorySeed as any);

  return {
    tenantId: tenantId || '',
    currentStaff,
    categories: categorySeed,
    categoryOptions: picker.options as { value: string; label: string }[],
    /** Every branch of the shop, as the inventory screen reads them. */
    loadBranches: async () => {
      const { data, error } = await supabase.from('branches').select('*').eq('tenant_id', tenantId);
      if (error) throw error;
      return data || [];
    },
    /** The SKUs and barcodes already used in the shop (the import's duplicate check). */
    loadTaken: async () => {
      const { data } = await supabase.from('inventory_items').select('sku, barcode').eq('tenant_id', tenantId);
      return {
        skus: new Set((data || []).map((i: any) => i.sku).filter(Boolean) as string[]),
        barcodes: new Set((data || []).map((i: any) => i.barcode).filter(Boolean) as string[]),
      };
    },
  };
}

export type InventoryActionContext = ReturnType<typeof useInventoryActionContext>;
