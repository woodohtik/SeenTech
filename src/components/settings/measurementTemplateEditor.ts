import type { MeasurementSetKey } from '../../constants/measurementFields';
import {
  MEASUREMENT_LIBRARY, newCustomFieldKey, type TemplateField, type TemplateRow,
} from '../../constants/measurementTemplate';

/**
 * The «قوالب المقاسات» screen's edits (seen-measurement-templates-task.md,
 * phase 2), as pure steps on a draft list -- the screen keeps the draft,
 * the preview reads it back through resolveMeasurementTemplate, and Save
 * writes it as rows in its order.
 */
export const CUSTOM_LIMIT = 20;

export interface DraftItem {
  key: string;
  kind: TemplateField['kind'];
  labels: { ar: string; en: string | null; ur: string | null } | null;
  tier: 'basic' | 'advanced';
  column: 'start' | 'end';
  required: boolean;
  hidden: boolean;
  customerVisible: boolean;
  archived: boolean;
  maxCm: number;
  zone: string | null;
}

/** The draft of a template: every field, entered or not, in its order. */
export function draftFrom(template: readonly TemplateField[]): DraftItem[] {
  return template.map((f) => ({
    key: f.key, kind: f.kind, labels: f.labels ?? null, tier: f.tier, column: f.column, required: f.required,
    hidden: f.hidden, customerVisible: f.customerVisible, archived: f.archived, maxCm: f.maxCm, zone: f.zone,
  }));
}

/** One place up (-1) or down (1); at either end, nothing changes. */
export function moveItem(items: readonly DraftItem[], index: number, step: -1 | 1): DraftItem[] {
  const to = index + step;
  if (index < 0 || index >= items.length || to < 0 || to >= items.length) return [...items];
  const next = [...items];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Dragged from one place to another. */
export function moveItemTo(items: readonly DraftItem[], from: number, to: number): DraftItem[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return [...items];
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function updateItem(items: readonly DraftItem[], key: string, patch: Partial<DraftItem>): DraftItem[] {
  return items.map((i) => (i.key === key ? { ...i, ...patch } : i));
}

/** From the library, at the end; one removed earlier comes back where it was. */
export function addLibraryItem(items: readonly DraftItem[], key: string): DraftItem[] {
  const existing = items.find((i) => i.key === key);
  if (existing) return existing.archived ? updateItem(items, key, { archived: false, hidden: false }) : [...items];
  const lib = MEASUREMENT_LIBRARY.find((m) => m.key === key);
  if (!lib) return [...items];
  return [...items, {
    key, kind: 'library', labels: null, tier: 'basic', column: lib.column, required: false, hidden: false,
    customerVisible: false, archived: false, maxCm: lib.maxCm, zone: lib.zone,
  }];
}

export interface CustomInput { ar: string; en: string; ur: string; column: 'start' | 'end'; tier: 'basic' | 'advanced'; maxCm: number }

/** The shop's own, by its name (Arabic required), at most 20 not archived. */
export function addCustomItem(items: readonly DraftItem[], input: CustomInput): { ok: true; items: DraftItem[] } | { ok: false; error: 'name' | 'limit' } {
  const ar = input.ar.trim();
  if (!ar) return { ok: false, error: 'name' };
  if (items.filter((i) => i.kind === 'custom' && !i.archived).length >= CUSTOM_LIMIT) return { ok: false, error: 'limit' };
  let key = newCustomFieldKey();
  while (items.some((i) => i.key === key)) key = newCustomFieldKey();
  return {
    ok: true,
    items: [...items, {
      key, kind: 'custom', labels: { ar: ar.slice(0, 40), en: input.en.trim().slice(0, 40) || null, ur: input.ur.trim().slice(0, 40) || null },
      tier: input.tier, column: input.column, required: false, hidden: false, customerVisible: false, archived: false,
      maxCm: Math.min(300, Math.max(1, Math.round(input.maxCm) || 100)), zone: null,
    }],
  };
}

/** Removed: a library or own measurement is archived (its stored values keep their name); a built-in one is only ever hidden. */
export function archiveItem(items: readonly DraftItem[], key: string): DraftItem[] {
  return items.map((i) => (i.key === key && i.kind !== 'builtin' ? { ...i, archived: true } : i));
}

/** The draft as rows of tenant_measurement_fields, in its order (sort 1, 2, ...). */
export function draftToRows(items: readonly DraftItem[], tenantId: string, setKey: MeasurementSetKey) {
  return items.map((i, index): TemplateRow & { tenant_id: string; set_key: MeasurementSetKey } => ({
    tenant_id: tenantId, set_key: setKey, field_key: i.key, kind: i.kind,
    label_ar: i.labels?.ar ?? null, label_en: i.labels?.en ?? null, label_ur: i.labels?.ur ?? null,
    sort: index + 1, tier: i.tier, column_side: i.column, required: i.required, hidden: i.hidden,
    customer_visible: i.customerVisible, archived: i.archived, zone: i.zone, max_cm: i.maxCm,
  }));
}

/** «رجّع الافتراضي»: the built-in and library rows go; the shop's own are archived. No customer value is touched. */
export function resetPlan(items: readonly DraftItem[]) {
  return {
    deleteKeys: items.filter((i) => i.kind !== 'custom').map((i) => i.key),
    archiveKeys: items.filter((i) => i.kind === 'custom' && !i.archived).map((i) => i.key),
  };
}
