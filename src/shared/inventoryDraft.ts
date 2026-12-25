/**
 * Salem's inventory draft (seen-salem-actions-inventory-task.md): what an employee described, checked
 * against the add screen's rules. Shared by the server tool (draftInventoryItem, which never writes) and
 * the draft card in the browser (which saves through createInventoryItem). No database, no React here.
 */

export type DraftKind = 'fabric' | 'product';
export type DraftTaxType = 'inclusive' | 'exclusive' | 'exempt';
export type DraftContentUnit = 'yard' | 'meter';

/** What the model may pass: everything optional (founder question 3 decides what is required). */
export interface InventoryDraftInput {
  name?: string;
  kind?: DraftKind;
  pricePerUnit?: number;
  unit?: string;
  rollContent?: number;
  contentUnit?: DraftContentUnit;
  fabricWidthCm?: number;
  costPrice?: number;
  wholesalePrice?: number;
  taxType?: DraftTaxType;
  minThreshold?: number;
  sku?: string;
  barcode?: string;
  supplierName?: string;
  openingQuantity?: number;
  description?: string;
}

export interface InventoryDraft extends Omit<InventoryDraftInput, 'supplierName'> {
  name: string;
  kind: DraftKind;
  unit: string;
  taxType: DraftTaxType;
  minThreshold: number;
  supplierId?: string;
  supplierName?: string;
}

export type MissingField = 'name' | 'kind' | 'pricePerUnit' | 'rollContent';

/** The add screen's defaults for what was not said (its empty form). */
export const DRAFT_DEFAULTS = { taxType: 'exclusive' as DraftTaxType, minThreshold: 0 };

const ROLL_UNITS = new Set(['roll', 'bolt']);

/** The add screen's needsRollContent for a fabric: sold by the roll, so a roll's content is required. */
export const draftNeedsRollContent = (kind: DraftKind | undefined, unit: string | undefined) =>
  kind === 'fabric' && ROLL_UNITS.has(unit ?? 'roll');

const defaultUnit = (kind: DraftKind | undefined) => (kind === 'product' ? 'piece' : 'roll');
const positive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** The required fields still missing, in the order Salem asks for them (all in one question). */
export function missingDraftFields(input: InventoryDraftInput): MissingField[] {
  const missing: MissingField[] = [];
  if (!input.name?.trim()) missing.push('name');
  if (input.kind !== 'fabric' && input.kind !== 'product') missing.push('kind');
  if (!positive(input.pricePerUnit)) missing.push('pricePerUnit');
  if (draftNeedsRollContent(input.kind, input.unit ?? defaultUnit(input.kind)) && !positive(input.rollContent)) missing.push('rollContent');
  return missing;
}

/** The draft as the card shows it: what was said, plus the add screen's defaults. Nothing invented. */
export function normalizeDraft(input: InventoryDraftInput): InventoryDraft {
  const kind = input.kind === 'product' ? 'product' : 'fabric';
  const unit = input.unit?.trim() || defaultUnit(kind);
  const draft: InventoryDraft = {
    name: (input.name ?? '').trim(),
    kind,
    unit,
    taxType: input.taxType ?? DRAFT_DEFAULTS.taxType,
    minThreshold: positive(input.minThreshold) ? input.minThreshold! : DRAFT_DEFAULTS.minThreshold,
  };
  if (positive(input.pricePerUnit)) draft.pricePerUnit = input.pricePerUnit;
  if (draftNeedsRollContent(kind, unit)) {
    if (positive(input.rollContent)) draft.rollContent = input.rollContent;
    draft.contentUnit = input.contentUnit ?? 'yard';
  }
  for (const k of ['fabricWidthCm', 'costPrice', 'wholesalePrice', 'openingQuantity'] as const) {
    if (positive(input[k])) draft[k] = input[k];
  }
  for (const k of ['sku', 'barcode', 'description'] as const) {
    const v = input[k]?.trim();
    if (v) draft[k] = v;
  }
  return draft;
}
