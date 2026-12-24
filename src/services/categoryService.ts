/**
 * categoryService -- فئات المخزون/الموردين القابلة للتخصيص لكل مستأجر
 * (seen-ux-fixes-batch-task.md #9). تحل محل القوائم الثابتة في
 * InventoryManager.tsx و Suppliers.tsx: كل مستأجر يمكنه إضافة فئة، إخفاء
 * فئة لا يحتاجها، وإعادة ترتيب القائمة. العناصر/الموردون الحاليون الذين
 * تحمل صفوفهم فئة مُخفاة لاحقاً يبقون يعملون طبيعياً -- الإخفاء يؤثر فقط
 * على قوائم الاختيار الجديدة، لا على البيانات الموجودة.
 *
 * SQL: supabase/migrations/20261012000000_tenant_categories.sql
 */

import { supabase } from '../lib/supabase/client';
import { logError } from '../lib/logger';

export type CategoryScope = 'inventory' | 'supplier';

export interface TenantCategory {
  id: string;
  tenant_id: string;
  scope: CategoryScope;
  category_key: string;
  label_ar: string;
  display_order: number;
  is_hidden: boolean;
  is_custom: boolean;
  /** length | count (seen-verticals-readiness-task.md Phase 1); absent on an older database. */
  measure_kind?: 'length' | 'count';
}

export interface CategorySeed {
  category_key: string;
  label_ar: string;
  /** Copied to the shop's category; absent = count (the column's default). */
  measure_kind?: 'length' | 'count';
}

/** القائمة الثابتة القديمة -- تُستخدم فقط لتبذير الصفوف أول مرة لنشاط mens_tailoring (الافتراضي). */
export const LEGACY_INVENTORY_CATEGORY_SEED: CategorySeed[] = [
  { category_key: 'fabric', label_ar: 'أقمشة', measure_kind: 'length' },
  { category_key: 'ready_made', label_ar: 'جاهز' },
  { category_key: 'thread', label_ar: 'خيوط' },
  { category_key: 'button', label_ar: 'أزرار' },
  { category_key: 'lining', label_ar: 'بطانات' },
  { category_key: 'accessories', label_ar: 'إكسسوارات' },
];

/** القائمة الثابتة القديمة لفئات الموردين -- نفس فكرة التبذير أول مرة. */
export const LEGACY_SUPPLIER_CATEGORY_SEED: CategorySeed[] = [
  { category_key: 'fabric', label_ar: 'أقمشة' },
  { category_key: 'accessories', label_ar: 'إكسسوارات' },
  { category_key: 'thread', label_ar: 'خيوط' },
  { category_key: 'button', label_ar: 'أزرار' },
  { category_key: 'lining', label_ar: 'بطانات' },
];

/**
 * يجلب فئات المستأجر لنطاق معيّن، ويبذرها أول مرة من seed (القائمة الثابتة
 * لنشاط mens_tailoring، أو فئات النشاط من vertical_inventory_categories
 * لأي نشاط آخر) إن لم توجد أي صفوف بعد. مرتّبة بـdisplay_order.
 */
export async function listCategories(
  tenantId: string,
  scope: CategoryScope,
  seed: CategorySeed[],
): Promise<TenantCategory[]> {
  const { data, error } = await supabase
    .from('tenant_categories')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('scope', scope)
    .order('display_order');
  if (error) throw error;
  const existing = (data || []) as TenantCategory[];
  // The standard ones are added while the shop has none of them -- also when it
  // already made one of its own (seen-live-audit-round2-2026-12-02-task.md, M2/M3:
  // a shop with only its own category never got the standard list).
  if (existing.some((c) => !c.is_custom) || seed.length === 0) return existing;
  const have = new Set(existing.map((c) => c.category_key));
  const missing = seed.filter((c) => !have.has(c.category_key));
  if (missing.length === 0) return existing;

  const rows = missing.map((c, i) => ({
    tenant_id: tenantId,
    scope,
    category_key: c.category_key,
    label_ar: c.label_ar,
    display_order: i,
    is_custom: false,
    // On every row: one insert has the columns of all its rows, so a row without it sent null and the
    // NOT NULL column refused the whole list. An older database (no column) is handled just below.
    measure_kind: c.measure_kind || 'count',
  }));
  let { data: inserted, error: insertError } = await supabase
    .from('tenant_categories')
    .insert(rows)
    .select('*');
  if (insertError && (insertError as { code?: string }).code === 'PGRST204') {
    // A database before 20261231000001 has no measure_kind column: seed without it.
    ({ data: inserted, error: insertError } = await supabase
      .from('tenant_categories')
      .insert(rows.map(({ measure_kind: _m, ...r }: any) => r))
      .select('*'));
  }
  if (insertError) {
    // Reported, not swallowed: a shop left with no categories offered only fabric units.
    logError(insertError, { source: 'categoryService.seed', scope });
    // سباق محتمل: تبذير آخر (تبويب آخر مفتوح لنفس المستأجر) سبقنا -- فقط أعد الجلب.
    const { data: retry } = await supabase
      .from('tenant_categories')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('scope', scope)
      .order('display_order');
    return (retry || []) as TenantCategory[];
  }
  // The standard ones first, the shop's own after them, as they were.
  const own = existing.map((c, i) => ({ ...c, display_order: missing.length + i }));
  return [...((inserted || []) as TenantCategory[]), ...own].sort((a, b) => a.display_order - b.display_order);
}

/** فئات ظاهرة فقط (لقوائم الاختيار) -- الفئات المخفاة تبقى في الإدارة فقط. */
export function visibleCategories(categories: TenantCategory[]): TenantCategory[] {
  return categories.filter((c) => !c.is_hidden);
}

function slugify(labelAr: string): string {
  const base = labelAr
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_]/gu, '');
  const suffix = Date.now().toString(36);
  return `custom_${base || 'cat'}_${suffix}`;
}

/** يضيف فئة جديدة مخصّصة في آخر القائمة، ويرجع الصف الجديد (لاستخدام category_key فوراً). */
export async function addCategory(
  tenantId: string,
  scope: CategoryScope,
  labelAr: string,
  existing: TenantCategory[],
): Promise<TenantCategory> {
  const nextOrder = existing.length > 0 ? Math.max(...existing.map((c) => c.display_order)) + 1 : 0;
  const { data, error } = await supabase
    .from('tenant_categories')
    .insert({
      tenant_id: tenantId,
      scope,
      category_key: slugify(labelAr),
      label_ar: labelAr.trim(),
      display_order: nextOrder,
      is_custom: true,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as TenantCategory;
}

export async function renameCategory(id: string, labelAr: string): Promise<void> {
  const { error } = await supabase.from('tenant_categories').update({ label_ar: labelAr.trim() }).eq('id', id);
  if (error) throw error;
}

export async function setCategoryHidden(id: string, isHidden: boolean): Promise<void> {
  const { error } = await supabase.from('tenant_categories').update({ is_hidden: isHidden }).eq('id', id);
  if (error) throw error;
}

/** يبدّل ترتيب فئتين متجاورتين (أزرار أعلى/أسفل في واجهة الإدارة). */
export async function swapCategoryOrder(a: TenantCategory, b: TenantCategory): Promise<void> {
  const [{ error: e1 }, { error: e2 }] = await Promise.all([
    supabase.from('tenant_categories').update({ display_order: b.display_order }).eq('id', a.id),
    supabase.from('tenant_categories').update({ display_order: a.display_order }).eq('id', b.id),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
}
