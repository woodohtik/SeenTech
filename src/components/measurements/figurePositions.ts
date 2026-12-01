import { type MeasurementKey, type MeasurementZone } from '../../constants/measurementFields';
import type { TemplateField } from '../../constants/measurementTemplate';

// Where a zone's value label sits on the 400x800 drawing.
const ZONE_LABEL_AT: Record<MeasurementZone, { x: number; y: number }> = {
  neck: { x: 200, y: 90 },
  shoulder: { x: 200, y: 145 },
  chest: { x: 200, y: 250 },
  waist: { x: 200, y: 380 },
  sleeve: { x: 63, y: 300 },
  sleeveTop: { x: 62, y: 240 },
  midSleeve: { x: 55, y: 356 },
  wrist: { x: 35, y: 520 },
  cuff: { x: 35, y: 440 },
  cuffWidth: { x: 365, y: 520 },
  length: { x: 240, y: 560 },
  bottomWidth: { x: 200, y: 700 },
  bottomHem: { x: 200, y: 752 },
};
// Where each measurement's number sits on the 400x800 drawing: beside its
// part, clear of the value pill (ZONE_LABEL_AT) that shows while editing.
const SLOT_AT: Record<MeasurementKey, { x: number; y: number }> = {
  length: { x: 222, y: 610 },
  shoulder: { x: 290, y: 128 },
  sleeve: { x: 362, y: 320 },
  chest: { x: 252, y: 252 },
  neck: { x: 252, y: 92 },
  handWidth: { x: 35, y: 548 },
  midSleeveWidth: { x: 14, y: 356 },
  cuffLength: { x: 40, y: 472 },
  bottomWidth: { x: 252, y: 700 },
  sleeveCuff: { x: 372, y: 388 },
  sleeveTopWidth: { x: 326, y: 238 },
  sleeveHem: { x: 360, y: 470 },
  cuffWidth: { x: 386, y: 508 },
  waist: { x: 148, y: 380 },
  bottomHem: { x: 148, y: 748 },
  neckFold: { x: 148, y: 92 },
};

export { ZONE_LABEL_AT, SLOT_AT };

/**
 * Where a template field's number sits on the thobe drawing (400x800): the
 * list's own places; the library's from the library; a shop's own beside the
 * zone it was tied to; else none (it goes under the drawing, «مقاسات إضافية»).
 * Shared by «بيانات ورسم» and the figure view (seen-measurement-templates-task.md).
 */
export function thobeFieldAt(f: TemplateField): { x: number; y: number } | null {
  if (f.kind === 'builtin') return SLOT_AT[f.key as MeasurementKey] ?? null;
  if (f.at) return f.at;
  if (f.zone) return { x: ZONE_LABEL_AT[f.zone].x + 34, y: ZONE_LABEL_AT[f.zone].y - 18 };
  return null;
}
