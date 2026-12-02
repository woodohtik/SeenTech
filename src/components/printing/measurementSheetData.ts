import type { MeasurementSetKey } from '../../constants/measurementFields';
import { fieldValue, type TemplateField } from '../../constants/measurementTemplate';
import { isUnsetStyleValue, type StyleGroup, type StyleGroupKey, type StyleOption } from '../../constants/styleOptions';
import { formatMeasurement, type MeasurementUnit } from '../../utils/measurementUnits';
import { THOBE_VIEW, thobeFieldAt } from '../measurements/figureGeometry';
import { DRESS_AT } from '../measurements/DressArt';
import { localDateISO } from '../../utils/localDate';

/**
 * The measurement sheet's content (seen-measurement-templates-task.md,
 * phase 6), every word already in both languages: Arabic and the shop's
 * second sheet language (English or Urdu). Blank -- names and lines to
 * write on -- or filled with the customer's values, notes and chosen
 * options. The customer's phone is never part of it.
 */
type Dict = Record<string, unknown>;
export interface SheetLabel { ar: string; second: string | null }
export interface SheetField {
  n: number;
  key: string;
  label: SheetLabel;
  value: string;
  note: string;
  /** Where its number sits on the drawing, as a fraction of its width and height; none: under the drawing. */
  at: { x: number; y: number } | null;
  /** The template's field: the thobe's board places its box from it (figureGeometry). */
  field: TemplateField;
}
export interface SheetOption { id: string; label: SheetLabel; chosen: boolean; imageUrl: string | null }
export interface SheetGroup { key: StyleGroupKey; label: SheetLabel; options: SheetOption[] }
export interface MeasurementSheetData {
  kind: 'blank' | 'filled';
  set: MeasurementSetKey;
  secondLang: 'en' | 'ur';
  shopName: string;
  logoUrl: string | null;
  customerName: string;
  orderNumber: string;
  date: string;
  unit: SheetLabel;
  fields: SheetField[];
  groups: SheetGroup[];
  text: Record<'title' | 'customer' | 'order' | 'date' | 'unit' | 'notes' | 'options' | 'extra', SheetLabel>;
}

export interface MeasurementSheetInput {
  kind: 'blank' | 'filled';
  set: MeasurementSetKey;
  template: readonly TemplateField[];
  groups: readonly StyleGroup[];
  values?: object | null;
  unit: MeasurementUnit;
  dicts: { ar: Dict; second: Dict };
  secondLang: 'en' | 'ur';
  shopName: string;
  logoUrl: string | null;
  customerName?: string | null;
  orderNumber?: string | number | null;
  date: Date;
}

/** A nested translation key in a locale file; null when missing. */
export function lookup(dict: Dict, key: string): string | null {
  let at: unknown = dict;
  for (const part of key.split('.')) {
    if (!at || typeof at !== 'object') return null;
    at = (at as Dict)[part];
  }
  return typeof at === 'string' ? at : null;
}

/** «مقاسات-<the customer>.pdf»: characters a file name cannot hold become dashes. */
export function sheetFileName(customerName: string | null | undefined, ar: Dict): string {
  const prefix = lookup(ar, 'measurement_sheet.file_prefix') ?? 'measurements';
  const name = (customerName || '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  return name ? `${prefix}-${name}.pdf` : `${prefix}.pdf`;
}

export function buildMeasurementSheet(input: MeasurementSheetInput): MeasurementSheetData {
  const { dicts, secondLang, kind } = input;
  const both = (key: string): SheetLabel => ({ ar: lookup(dicts.ar, key) ?? key, second: lookup(dicts.second, key) });
  const filled = kind === 'filled';
  const values = (filled && input.values && typeof input.values === 'object' ? input.values : {}) as Record<string, unknown>;
  const notes = (values.fieldNotes && typeof values.fieldNotes === 'object' ? values.fieldNotes : {}) as Record<string, unknown>;

  const fields = input.template.filter((f) => f.slot > 0).map((f, i): SheetField => {
    const label: SheetLabel = f.labels
      ? { ar: f.labels.ar, second: f.labels[secondLang] ?? null }
      : both(f.labelKey ?? f.key);
    const v = filled ? fieldValue(values, f) : 0;
    const note = filled && typeof notes[f.key] === 'string' ? String(notes[f.key]).trim() : '';
    const raw = input.set === 'womens' ? DRESS_AT[f.key] ?? null : thobeFieldAt(f);
    const at = raw ? (input.set === 'womens' ? { x: raw.x / 100, y: raw.y / 100 } : { x: raw.x / THOBE_VIEW.w, y: raw.y / THOBE_VIEW.h }) : null;
    return { n: i + 1, key: f.key, label, value: v > 0 ? formatMeasurement(v, input.unit) : '', note, at, field: f };
  });

  const optionLabel = (o: StyleOption): SheetLabel => (o.kind === 'custom'
    ? { ar: o.labels?.ar ?? o.label ?? o.id, second: o.labels?.[secondLang] ?? null }
    : both(o.labelKey!));
  const chosenOf = (key: string) => (typeof values[key] === 'string' && !isUnsetStyleValue(key, values[key]) ? String(values[key]) : '');
  // A group the shop hid: not on a blank sheet; on a filled one only with its
  // value chosen (seen-splash-pickers-style-groups-google-signup-task.md, phase 4).
  const groups = input.groups.filter((g) => !g.hidden || (filled && !!chosenOf(g.key))).map((g): SheetGroup => {
    const chosen = chosenOf(g.key);
    const shown = g.all.filter((o) => !o.hidden || o.id === chosen);
    return {
      key: g.key,
      label: both(g.labelKey),
      options: shown.map((o) => ({ id: o.id, label: optionLabel(o), chosen: !!chosen && o.id === chosen, imageUrl: o.imageUrl })),
    };
  });

  return {
    kind, set: input.set, secondLang,
    shopName: input.shopName, logoUrl: input.logoUrl,
    customerName: filled ? (input.customerName || '') : '',
    orderNumber: filled && input.orderNumber != null && input.orderNumber !== '' ? String(input.orderNumber) : '',
    date: localDateISO(input.date),
    unit: both(input.unit === 'inch' ? 'measurements.unit_inch' : 'measurements.unit_cm'),
    fields, groups,
    text: {
      title: both('measurement_sheet.title'), customer: both('measurement_sheet.customer'), order: both('measurement_sheet.order'),
      date: both('measurement_sheet.date'), unit: both('measurement_sheet.unit'), notes: both('measurement_sheet.notes'),
      options: both('measurement_sheet.options'), extra: both('measurement_sheet.extra'),
    },
  };
}
