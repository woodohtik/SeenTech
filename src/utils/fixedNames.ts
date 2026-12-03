import type { TFunction } from 'i18next';
import { LEGACY_INVENTORY_CATEGORY_SEED, LEGACY_SUPPLIER_CATEGORY_SEED } from '../services/categoryService';

/**
 * Names the system wrote itself are stored in Arabic: the standard
 * categories, the default branch, the walk-in customer on a cash sale. They
 * are shown in the reader's language; a name the shop typed or changed stays
 * as it is. (seen-live-audit-round3-2026-12-03-task.md N2, founder question 4)
 */

const STANDARD_CATEGORY_LABELS = new Map<string, string>(
  [...LEGACY_INVENTORY_CATEGORY_SEED, ...LEGACY_SUPPLIER_CATEGORY_SEED].map((c) => [c.category_key, c.label_ar]),
);

export function categoryDisplayLabel(
  c: { category_key: string; label_ar: string; is_custom?: boolean | null },
  t: TFunction,
): string {
  const standard = !c.is_custom && STANDARD_CATEGORY_LABELS.get(c.category_key) === c.label_ar;
  return standard ? t(`categories.standard.${c.category_key}`, c.label_ar) : c.label_ar;
}

/** What the till stores for a sale with no customer picked (and the printed form of it). */
const WALK_IN_NAMES = new Set(['عميل نقدي', 'عميل نقدي / Guest Customer']);

export function customerDisplayName(name: string | null | undefined, t: TFunction): string {
  const n = (name || '').trim();
  return !n || WALK_IN_NAMES.has(n) ? t('pos.walk_in_customer') : n;
}

/** The names onboarding gave the first branch, then and now. */
const DEFAULT_BRANCH_NAMES = new Set(['المعرض الرئيسي', 'الفرع الرئيسي']);

export function branchDisplayName(name: string | null | undefined, t: TFunction): string {
  const n = (name || '').trim();
  // Arabic's text is the stored name itself ({{name}}), whichever of the two it was.
  return DEFAULT_BRANCH_NAMES.has(n) ? t('branches_fixed.default_branch', { name: n, defaultValue: n }) : n;
}
