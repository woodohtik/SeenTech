import type { MeasurementZone } from './measurementFields';

/**
 * The measurement library (seen-measurement-templates-task.md, question 3):
 * the measurements of the tailor's paper sheet the founder sent that the
 * shop's list lacks. All off; a shop turns on the ones it uses. Each has a
 * place on the thobe drawing (880x1000, components/measurements/figureGeometry.ts;
 * seen-figure-template-thobe-redesign-task.md)
 * and, where one fits, the zone it lights.
 *
 * Kept apart from measurementFields.ts (which reads only the keys) so the
 * two never import each other.
 */
export interface LibraryMeasurement {
  key: string;
  /** Where its value is stored: `top` for a key the customer object already has (hips), else `custom`. */
  storage: 'top' | 'custom';
  column: 'start' | 'end';
  maxCm: number;
  zone: MeasurementZone | null;
  /** Where it is measured on the thobe drawing (880x1000): its box sits there unless another is in the way. */
  at: { x: number; y: number };
}

export const MEASUREMENT_LIBRARY: readonly LibraryMeasurement[] = [
  { key: 'shoulderDropRight', storage: 'custom', column: 'start', maxCm: 30, zone: 'shoulder', at: { x: 333, y: 130 } },
  { key: 'shoulderDropLeft', storage: 'custom', column: 'start', maxCm: 30, zone: 'shoulder', at: { x: 547, y: 130 } },
  { key: 'fullChest', storage: 'custom', column: 'start', maxCm: 200, zone: 'chest', at: { x: 440, y: 251 } },
  // The old hips value (stored at the top since before the approved list) comes back here.
  { key: 'hips', storage: 'top', column: 'start', maxCm: 200, zone: 'waist', at: { x: 440, y: 590 } },
  { key: 'armhole', storage: 'custom', column: 'end', maxCm: 100, zone: 'sleeveTop', at: { x: 283, y: 230 } },
  { key: 'backLength', storage: 'custom', column: 'start', maxCm: 300, zone: 'length', at: { x: 530, y: 640 } },
  { key: 'takaleesLength', storage: 'custom', column: 'end', maxCm: 150, zone: 'bottomWidth', at: { x: 594, y: 584 } },
  { key: 'takaleesWidth', storage: 'custom', column: 'end', maxCm: 100, zone: 'bottomWidth', at: { x: 286, y: 584 } },
  { key: 'neckFront', storage: 'custom', column: 'start', maxCm: 100, zone: 'neck', at: { x: 440, y: 118 } },
  { key: 'neckBack', storage: 'custom', column: 'start', maxCm: 100, zone: 'neck', at: { x: 440, y: 66 } },
  { key: 'neckOpening', storage: 'custom', column: 'start', maxCm: 100, zone: 'neck', at: { x: 440, y: 84 } },
  { key: 'pocketDrop', storage: 'custom', column: 'end', maxCm: 100, zone: null, at: { x: 528, y: 200 } },
  { key: 'pocketWidth', storage: 'custom', column: 'end', maxCm: 50, zone: null, at: { x: 528, y: 214 } },
  { key: 'pocketLength', storage: 'custom', column: 'end', maxCm: 50, zone: null, at: { x: 560, y: 244 } },
  { key: 'jabzorLength', storage: 'custom', column: 'end', maxCm: 100, zone: null, at: { x: 458, y: 290 } },
  { key: 'jabzorWidth', storage: 'custom', column: 'end', maxCm: 30, zone: null, at: { x: 440, y: 440 } },
];

export const MEASUREMENT_LIBRARY_KEYS: readonly string[] = MEASUREMENT_LIBRARY.map((m) => m.key);

/** A shop's own measurement key: c_ and 3-16 letters or digits (the database checks the same). */
export const CUSTOM_FIELD_KEY_RE = /^c_[a-z0-9]{3,16}$/;

/** A key stored in measurements.custom: a library one stored there, or a shop's own. */
export function isCustomValueKey(key: string): boolean {
  return CUSTOM_FIELD_KEY_RE.test(key) || MEASUREMENT_LIBRARY.some((m) => m.key === key && m.storage === 'custom');
}
