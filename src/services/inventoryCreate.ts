/**
 * The add-item save, moved out of AddItemModal word for word (seen-salem-actions-inventory-task.md,
 * phase 1): the item, a row in every branch, the opening balance on the main branch, and «مبروك» for
 * the shop's first fabric. The inventory screen and Salem's draft card both save through it, in the
 * browser, with the signed-in staff member's session (RLS) -- the server never writes an item.
 * A product with variants (the advanced mode) gets its opening balance per variant, in the modal.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Branch } from '../types';
import { generateInternalBarcode } from '../lib/barcode';
import { openingBaseQuantity } from '../utils/openingBalance';
import { encodeInventoryDescription } from '../utils/b2bHelper';
import type { ContentUnit } from '../utils/fabricUomConverter';
import { mapCategoryKeyToLegacyCategory } from './verticalService';
import { isFabricCategory, resolveUnitColumns } from '../utils/itemUnits'; // the same functions ProductFormFields re-exports
import { generateSKU } from '../components/Inventory/generateSKU';
import { celebrateStockItem } from '../components/celebrate/celebrate';

/** The add screen's empty form (its defaults: a fabric by the roll, tax exclusive, no alarm). */
export const defaultItemForm = () => ({
  name: "",
  category: "fabric",
  unit: "roll",
  conversionRate: 1,
  rollContent: 0,
  contentUnit: "yard" as ContentUnit,
  fabricWidthCm: 0,
  minThreshold: 0, // M4 (round 2): no shortage alarm until the shop sets a minimum
  pricePerUnit: 0,
  costPrice: 0,
  wholesalePrice: 0,
  isService: false,
  addsToUrgent: false,
  trackRolls: false,
  description: "",
  sku: "",
  barcode: "",
  collarType: "",
  cuffType: "",
  pocketType: "",
  chestStyle: "",
  taxType: "exclusive" as "inclusive" | "exclusive" | "exempt",
  mainImage: "",
  showInPos: true,
  supplierId: "",
  openingBalance: 0,
});

export type ItemForm = ReturnType<typeof defaultItemForm>;

export interface CreateItemContext {
  tenantId: string;
  branches: Branch[] | any[];
  currentStaff?: { id?: string; name?: string } | null;
  /** The advanced mode: the variants take the opening balance (AddItemModal does it). */
  openingOnVariants?: boolean;
  /** A ready-made shop: «مبروك» for its first product rather than its first fabric. */
  readyMade?: boolean;
}

export async function createInventoryItem(
  client: SupabaseClient<any, any, any> | any,
  form: ItemForm,
  { tenantId, branches, currentStaff, openingOnVariants = false, readyMade = false }: CreateItemContext,
): Promise<{ item: any; openingSaved: boolean }> {
  let openingSaved = true;
  // seen-fields-categories-referral-task.md #3 -- الرصيد الافتتاحي حُذف
  // من نموذج الإضافة؛ كل منتج جديد يُنشأ برصيد صفر، والرصيد الحقيقي
  // يُدخَل لاحقاً من أمر الشراء (addNewItemInline أدناه، أو شاشة
  // المخزون للتعديل اليدوي).
  const defaultQty = 0;
  const sanitizedSku = form.sku ? form.sku.replace(/\D/g, '') : generateSKU();
  const itemData: any = {
    name: form.name,
    // category (enum قديم) يجب أن تبقى دومًا قيمة صالحة له حتى لأنشطة
    // جديدة لا وجود لفئتها هناك؛ category_key هو المصدر الفعلي الجديد.
    category: mapCategoryKeyToLegacyCategory(form.category),
    category_key: form.category,
    unit: form.unit,
    ...resolveUnitColumns(form),
    fabric_width_cm: isFabricCategory(form.category) && form.fabricWidthCm > 0 ? form.fabricWidthCm : null,
    min_threshold: form.minThreshold,
    price_per_unit: form.pricePerUnit,
    // A fabric store's wholesale price; none = NULL (seen-open-verticals-task.md, wave 1).
    wholesale_price: Number((form as any).wholesalePrice) > 0 ? Number((form as any).wholesalePrice) : null,
    is_service: !!(form as any).isService,
    adds_to_urgent: !!(form as any).isService && !!(form as any).addsToUrgent,
    track_rolls: !(form as any).isService && !!(form as any).trackRolls,
    description: encodeInventoryDescription(form.costPrice, form.taxType, form.description),
    sku: sanitizedSku,
    // An EAN-13 the shop does not use yet (lib/barcode.ts), not ten random digits.
    barcode: form.barcode?.trim() || await generateInternalBarcode(),
    quantity: defaultQty,
    images: form.mainImage ? [{ url: form.mainImage }] : [],
    collar_type: form.category === "ready_made" ? form.collarType : undefined,
    cuff_type: form.category === "ready_made" ? form.cuffType : undefined,
    pocket_type: form.category === "ready_made" ? form.pocketType : undefined,
    chest_style: form.category === "ready_made" ? form.chestStyle : undefined,
    show_in_pos: form.showInPos,
    supplier_id: form.supplierId || null,
    opening_balance: defaultQty,
    tenant_id: tenantId,
    updated_at: new Date().toISOString(),
  };

  const { data: item, error: itemError } = await client
    .from("inventory_items")
    .insert(itemData)
    .select()
    .single();
  if (itemError) throw itemError;
  void celebrateStockItem(item, readyMade); // «مبروك» for the shop's first fabric, or a ready-made shop's first product

  const mainBranch = branches.find((b: any) => b.is_main) || branches[0];
  const branchInventoryInserts = branches.map((branch: Branch) => {
    const initialQty =
      branch.id === mainBranch?.id ? defaultQty : 0;
    return {
      branch_id: branch.id,
      item_id: item.id,
      quantity: initialQty,
      tenant_id: tenantId,
      updated_at: new Date().toISOString(),
    };
  });

  const { error: branchError } = await client
    .from("branch_inventory")
    .insert(branchInventoryInserts);
  if (branchError) throw branchError;

  // Log initial stock addition if any
  if (defaultQty > 0 && mainBranch) {
    await client.from("stock_ledger").insert({
      item_id: item.id,
      branch_id: mainBranch.id,
      type: "addition",
      previous_quantity: 0,
      new_quantity: defaultQty,
      change: defaultQty,
      staff_id: currentStaff?.id || "",
      staff_name: currentStaff?.name || "Staff",
      tenant_id: tenantId,
      created_at: new Date().toISOString(),
    });
  }

  // The opening quantity, as a stock movement "opening balance" (once per
  // item). A product with variants gets it per variant, in AddItemModal, after the
  // variants exist -- not on the product, where the POS could not sell it.
  const openingQty = openingBaseQuantity(Number(form.openingBalance) || 0, form as any);
  if (openingQty > 0 && mainBranch && !openingOnVariants) {
    const { error: openingError } = await client.rpc('record_opening_balance', {
      p_item_id: item.id, p_branch_id: mainBranch.id, p_quantity: openingQty,
    });
    if (openingError) openingSaved = false;
  }

  return { item, openingSaved };
}
