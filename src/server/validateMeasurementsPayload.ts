import type { Measurements } from '../types';
import { ALL_NUMERIC_MEASUREMENT_KEYS, validateFieldNotes } from '../constants/measurementFields';

// The one measurement list. An unknown key rejects the whole payload below, so
// this must never fall behind what the form sends.
const NUMERIC_FIELDS = ALL_NUMERIC_MEASUREMENT_KEYS;

const THOBE_NUMERIC_FIELDS = [
  'collar', 'chest', 'shoulders', 'sleeves', 'length', 'bottomWidth',
] as const;

const FREE_TEXT_FIELDS = [
  'collarType', 'cuffType', 'pocketType', 'chestStyle', 'shoulderStyle', 'cuttingType',
  // seen-measurement-templates-task.md, phase 5.
  'collarTip', 'pocketShape', 'cuffStyle', 'jabzorShape',
] as const;

const COLLAR_PADDING_VALUES = ['hard', 'soft'] as const;
const CLOSURE_TYPE_VALUES = ['zipper', 'buttons', 'snaps'] as const;
const CLOSURE_VISIBILITY_VALUES = ['hidden', 'visible'] as const;

const ALLOWED_TOP_LEVEL_KEYS = new Set<string>([
  ...NUMERIC_FIELDS,
  ...FREE_TEXT_FIELDS,
  'collarPadding',
  'thobeMeasurements',
  'closureType',
  'closureVisibility',
  // A note per measurement (staff only; the public link never sends it).
  'fieldNotes',
  // The shop template's library and own measurements shown to the customer
  // (seen-measurement-templates-task.md): checked key by key below.
  'custom',
]);

const MAX_MEASUREMENT_CM = 300;
const MAX_FREE_TEXT_LENGTH = 40;

export type ValidateMeasurementsResult =
  | { ok: true; value: Measurements }
  | { ok: false; error: string };

function isPlainObject(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

function isValidNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_MEASUREMENT_CM;
}

export interface ValidateMeasurementsOptions {
  /** The shop's measurements stored in `custom` that its link shows (its template); none when left out. */
  customKeys?: ReadonlySet<string>;
  /**
   * The tailoring groups the shop hid (seen-splash-pickers-style-groups-google-signup-task.md,
   * phase 4): their values are left out -- not refused -- and the route keeps
   * what the customer had (keepHiddenStyleValues).
   */
  hiddenStyleGroups?: ReadonlySet<string>;
}

export function validateMeasurementsPayload(raw: unknown, options: ValidateMeasurementsOptions = {}): ValidateMeasurementsResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'measurements must be an object' };
  }
  const hidden = options.hiddenStyleGroups;
  const input = hidden?.size ? Object.fromEntries(Object.entries(raw).filter(([k]) => !hidden.has(k))) : raw;

  for (const key of Object.keys(input)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
      return { ok: false, error: `unknown field: ${key}` };
    }
  }

  const value: Record<string, unknown> = {};

  for (const field of NUMERIC_FIELDS) {
    const raw = input[field];
    if (raw === undefined || raw === null) continue;
    if (!isValidNumber(raw)) {
      return { ok: false, error: `invalid value for ${field}` };
    }
    value[field] = raw;
  }

  for (const field of FREE_TEXT_FIELDS) {
    const raw = input[field];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string' || raw.length > MAX_FREE_TEXT_LENGTH) {
      return { ok: false, error: `invalid value for ${field}` };
    }
    value[field] = raw;
  }

  if (input.collarPadding !== undefined && input.collarPadding !== null) {
    if (!(COLLAR_PADDING_VALUES as readonly unknown[]).includes(input.collarPadding)) {
      return { ok: false, error: 'invalid collarPadding' };
    }
    value.collarPadding = input.collarPadding;
  }

  if (input.closureType !== undefined && input.closureType !== null) {
    if (!(CLOSURE_TYPE_VALUES as readonly unknown[]).includes(input.closureType)) {
      return { ok: false, error: 'invalid closureType' };
    }
    value.closureType = input.closureType;
  }

  if (input.closureVisibility !== undefined && input.closureVisibility !== null) {
    if (!(CLOSURE_VISIBILITY_VALUES as readonly unknown[]).includes(input.closureVisibility)) {
      return { ok: false, error: 'invalid closureVisibility' };
    }
    value.closureVisibility = input.closureVisibility;
  }

  if (input.thobeMeasurements !== undefined && input.thobeMeasurements !== null) {
    const thobeInput = input.thobeMeasurements;
    if (!isPlainObject(thobeInput)) {
      return { ok: false, error: 'invalid thobeMeasurements' };
    }
    for (const key of Object.keys(thobeInput)) {
      if (!(THOBE_NUMERIC_FIELDS as readonly string[]).includes(key)) {
        return { ok: false, error: `unknown thobeMeasurements field: ${key}` };
      }
    }
    const thobeValue: Record<string, number> = {};
    for (const field of THOBE_NUMERIC_FIELDS) {
      const raw = thobeInput[field];
      if (raw === undefined || raw === null) continue;
      if (!isValidNumber(raw)) {
        return { ok: false, error: `invalid value for thobeMeasurements.${field}` };
      }
      thobeValue[field] = raw;
    }
    value.thobeMeasurements = thobeValue;
  }

  if (input.custom !== undefined && input.custom !== null) {
    if (!isPlainObject(input.custom)) {
      return { ok: false, error: 'invalid custom' };
    }
    const allowed = options.customKeys ?? new Set<string>();
    const customValue: Record<string, number> = {};
    for (const [key, raw] of Object.entries(input.custom)) {
      if (!allowed.has(key)) return { ok: false, error: `unknown field: custom.${key}` };
      if (raw === undefined || raw === null) continue;
      if (!isValidNumber(raw)) return { ok: false, error: `invalid value for custom.${key}` };
      customValue[key] = raw;
    }
    if (Object.keys(customValue).length) value.custom = customValue;
  }

  const notes = validateFieldNotes(input.fieldNotes);
  if (!notes.ok) {
    return { ok: false, error: `invalid fieldNotes${notes.key ? `.${notes.key}` : ''}: ${notes.error}` };
  }
  if (notes.value) value.fieldNotes = notes.value;

  return { ok: true, value: value as Measurements };
}
