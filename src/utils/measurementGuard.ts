/**
 * A measurement that does not look right (seen-measure-guard-task.md, phase 1):
 * the staff is warned and offered the fix in one press, and the warning never
 * stops a save -- it asks for a confirmation (Q1). Five reasons:
 *  - range: out of every usual size for this measurement (GUARD_RANGES_CM);
 *  - unit: usual if read in the other unit (a cm figure in an inch shop, or
 *    the opposite); the number converted is offered;
 *  - decimal: usual divided by ten (445 for 44.5); that is offered;
 *  - relation: does not go with another measurement (GUARD_RELATIONS);
 *  - change: further than its limit from the customer's saved one; the saved
 *    one is offered.
 * For a number out of range only the first of unit / decimal / range is
 * said, and no change (the first warning is enough). All in cm; what is
 * offered is in the shop's unit, to the quarter, as the fields show it.
 */
import { GUARD_CHANGE_CM, GUARD_RANGES_CM, GUARD_RELATIONS, GUARD_WOMENS_RANGED } from '../constants/measurementFields';
import { fieldValue, type TemplateField } from '../constants/measurementTemplate';
import { formatMeasurement, roundToQuarter, type MeasurementUnit } from './measurementUnits';

const CM_PER_INCH = 2.54;

export type GuardKind = 'range' | 'unit' | 'decimal' | 'relation' | 'change';

export interface GuardWarning {
  kind: GuardKind;
  message: string;
  /** What is offered, in the shop's unit. */
  fix?: number;
}

export interface GuardInput {
  /** The measurements as they are now (cm). */
  values: unknown;
  /** The customer's saved measurements (cm), when there are. */
  saved?: unknown;
  unit: MeasurementUnit;
  set: 'thobe' | 'womens' | string | null | undefined;
  /** The measurements entered (the shop's template). */
  fields: readonly Pick<TemplateField, 'key' | 'storage'>[];
  t: (key: string, params?: Record<string, unknown>) => string;
  /** A measurement's name, for «{name}». */
  labelOf: (key: string) => string;
  /** cm of what was typed, when the field kept its cap (maxCm) instead: that number is the one checked. */
  typed?: Readonly<Record<string, number>>;
  /** Who reads it: the customer's own link says «مقاسك المحفوظ». */
  audience?: 'staff' | 'customer';
}

type Range = { min: number; max: number; change: number };

function rangeOf(set: GuardInput['set'], field: Pick<TemplateField, 'key' | 'storage'>): Range | null {
  if (field.storage === 'custom') return null;
  if (set === 'womens' && !GUARD_WOMENS_RANGED.includes(field.key)) return null;
  return GUARD_RANGES_CM[field.key] ?? null;
}

/** Every measurement with something to say, by key; nothing for one that looks right. */
export function measurementWarnings({ values, saved, unit, set, fields, t, labelOf, typed = {}, audience = 'staff' }: GuardInput): Record<string, GuardWarning[]> {
  const cm: Record<string, number> = {};
  for (const f of fields) {
    const v = typed[f.key] ?? fieldValue(values, f);
    if (v > 0) cm[f.key] = v;
  }
  const inUnit = (c: number) => (unit === 'inch' ? c / CM_PER_INCH : c);
  const offer = (c: number) => roundToQuarter(inUnit(c));
  // The figures said in the messages, as the fields show them (kept left to right in Arabic).
  const shown = (c: number) => `⁦${formatMeasurement(c, unit)}⁩`;
  const within = (c: number, r: Range) => c >= r.min && c <= r.max;

  const out: Record<string, GuardWarning[]> = {};
  for (const f of fields) {
    const c = cm[f.key];
    if (c === undefined) continue;
    const list: GuardWarning[] = [];
    const range = rangeOf(set, f);
    const outside = !!range && !within(c, range);
    if (range && outside) {
      const typedNumber = inUnit(c);
      // The same number in the other unit: as cm in an inch shop, as inches in a cm shop.
      const otherCm = unit === 'inch' ? typedNumber : typedNumber * CM_PER_INCH;
      if (within(otherCm, range)) {
        list.push({ kind: 'unit', message: t(unit === 'inch' ? 'measurements.guard.unit_cm' : 'measurements.guard.unit_inch'), fix: offer(otherCm) });
      } else if (within(c / 10, range)) {
        list.push({ kind: 'decimal', message: t('measurements.guard.decimal'), fix: offer(c / 10) });
      } else {
        list.push({
          kind: 'range',
          message: t(c > range.max ? 'measurements.guard.range_high' : 'measurements.guard.range_low', { name: labelOf(f.key), min: shown(range.min), max: shown(range.max) }),
        });
      }
    }
    if (set !== 'womens') {
      for (const rel of GUARD_RELATIONS) {
        const other = cm[rel.other];
        if (rel.key !== f.key || other === undefined) continue;
        const off = rel.rule === 'below' ? c >= other * rel.ratio : Math.abs(c - other) > rel.within;
        if (off) {
          list.push({
            kind: 'relation',
            message: t(`measurements.guard.relation_${rel.reason}`, { name: labelOf(f.key), other: labelOf(rel.other), limit: rel.rule === 'near' ? shown(rel.within) : undefined }),
          });
        }
      }
    }
    const before = saved ? fieldValue(saved, f) : 0;
    if (!outside && before > 0 && Math.abs(c - before) > (range?.change ?? GUARD_CHANGE_CM)) {
      list.push({ kind: 'change', message: t(audience === 'customer' ? 'measurements.guard.change_customer' : 'measurements.guard.change', { old: shown(before) }), fix: offer(before) });
    }
    if (list.length) out[f.key] = list;
  }
  return out;
}
