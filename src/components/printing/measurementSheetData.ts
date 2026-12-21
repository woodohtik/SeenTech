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
  /** Blank: every group and option, to tick by hand. Filled: the chosen option of each group that has one, nothing else. */
  groups: SheetGroup[];
  /** The piece's extras and embroidery (filled only), one card «إضافات». */
  extras: string[];
  /** Links to the photos of its «إضافات أخرى» (filled only), in the same card (seen-order-inline-customer-task.md). */
  extraPhotos: string[];
  /** «القطعة 1 من 2: <the piece>» on an order with more than one piece; null otherwise. */
  piece: SheetLabel | null;
  text: Record<SheetTextKey, SheetLabel>;
}
type SheetTextKey = 'title' | 'customer' | 'order' | 'date' | 'unit' | 'notes' | 'options' | 'extra'
  | 'measurements' | 'selected_options' | 'extras' | 'continued';
/** Which pieces of an order a sheet is for (seen-order-sheet-untaxed-invoice-task.md, question 5). */
export interface SheetPieceRef { numbers: number[]; total: number; name: string }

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
  piece?: SheetPieceRef | null;
  extras?: readonly string[];
  /** Links to the photos of the piece's «إضافات أخرى». */
  extraPhotos?: readonly string[];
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

/**
 * «مقاسات-<the customer>.pdf», an order's «مقاسات-<the customer>-<the order number>.pdf»:
 * characters a file name cannot hold become dashes.
 */
export function sheetFileName(customerName: string | null | undefined, ar: Dict, orderNumber?: string | number | null): string {
  const prefix = lookup(ar, 'measurement_sheet.file_prefix') ?? 'measurements';
  const clean = (v: unknown) => String(v ?? '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  return [prefix, clean(customerName), clean(orderNumber)].filter(Boolean).join('-') + '.pdf';
}

/** A locale's text with its {{placeholders}} filled. */
export function fillText(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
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
  // Filled: the chosen option alone, a group with none left out
  // (seen-order-sheet-untaxed-invoice-task.md, question 3); blank: all of them.
  const offered = filled ? input.groups.filter((g) => g.all.some((o) => o.id === chosenOf(g.key)))
    : input.groups.filter((g) => !g.hidden);
  const groups = offered.map((g): SheetGroup => {
    const chosen = chosenOf(g.key);
    const shown = filled ? g.all.filter((o) => o.id === chosen) : g.all.filter((o) => !o.hidden);
    return {
      key: g.key,
      label: both(g.labelKey),
      options: shown.map((o) => ({ id: o.id, label: optionLabel(o), chosen: !!chosen && o.id === chosen, imageUrl: o.imageUrl })),
    };
  });

  const pieceLabel = (dict: Dict): string | null => {
    const p = input.piece;
    if (!filled || !p) return null;
    const text = lookup(dict, p.numbers.length > 1 ? 'measurement_sheet.pieces' : 'measurement_sheet.piece');
    if (!text) return null;
    const list = p.numbers.join(lookup(dict, 'measurement_sheet.pieces_join') ?? ', ');
    return fillText(text, { n: p.numbers[0], total: p.total, list, name: p.name });
  };
  const pieceAr = pieceLabel(dicts.ar);

  return {
    kind, set: input.set, secondLang,
    shopName: input.shopName, logoUrl: input.logoUrl,
    customerName: filled ? (input.customerName || '') : '',
    orderNumber: filled && input.orderNumber != null && input.orderNumber !== '' ? String(input.orderNumber) : '',
    date: localDateISO(input.date),
    unit: both(input.unit === 'inch' ? 'measurements.unit_inch' : 'measurements.unit_cm'),
    fields, groups,
    extras: filled ? (input.extras ?? []).map((x) => String(x).trim()).filter(Boolean) : [],
    extraPhotos: filled ? [...(input.extraPhotos ?? [])] : [],
    piece: pieceAr ? { ar: pieceAr, second: pieceLabel(dicts.second) } : null,
    text: {
      title: both('measurement_sheet.title'), customer: both('measurement_sheet.customer'), order: both('measurement_sheet.order'),
      date: both('measurement_sheet.date'), unit: both('measurement_sheet.unit'), notes: both('measurement_sheet.notes'),
      options: both('measurement_sheet.options'), extra: both('measurement_sheet.extra'),
      measurements: both('measurement_sheet.measurements'), selected_options: both('measurement_sheet.selected_options'),
      extras: both('measurement_sheet.extras'), continued: both('measurement_sheet.continued'),
    },
  };
}
