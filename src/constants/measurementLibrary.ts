import type { MeasurementZone } from './measurementFields';

/**
 * The measurement library (seen-measurement-templates-task.md, question 3):
 * the measurements of the tailor's paper sheet the founder sent that the
 * shop's list lacks. All off; a shop turns on the ones it uses. Each has a
 * place for its number on the thobe drawing (400x800, as the built-in ones)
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
  /** Its number on the thobe drawing (400x800). */
  at: { x: number; y: number };
}

export const MEASUREMENT_LIBRARY: readonly LibraryMeasurement[] = [
  { key: 'shoulderDropRight', storage: 'custom', column: 'start', maxCm: 30, zone: 'shoulder', at: { x: 318, y: 150 } },
  { key: 'shoulderDropLeft', storage: 'custom', column: 'start', maxCm: 30, zone: 'shoulder', at: { x: 82, y: 150 } },
  { key: 'fullChest', storage: 'custom', column: 'start', maxCm: 200, zone: 'chest', at: { x: 148, y: 252 } },
  // The old hips value (stored at the top since before the approved list) comes back here.
  { key: 'hips', storage: 'top', column: 'start', maxCm: 200, zone: 'waist', at: { x: 252, y: 420 } },
  { key: 'armhole', storage: 'custom', column: 'end', maxCm: 100, zone: 'sleeveTop', at: { x: 108, y: 196 } },
  { key: 'backLength', storage: 'custom', column: 'start', maxCm: 300, zone: 'length', at: { x: 178, y: 640 } },
  { key: 'takaleesLength', storage: 'custom', column: 'end', maxCm: 150, zone: 'bottomWidth', at: { x: 316, y: 600 } },
  { key: 'takaleesWidth', storage: 'custom', column: 'end', maxCm: 100, zone: 'bottomWidth', at: { x: 84, y: 600 } },
  { key: 'neckFront', storage: 'custom', column: 'start', maxCm: 100, zone: 'neck', at: { x: 226, y: 126 } },
  { key: 'neckBack', storage: 'custom', column: 'start', maxCm: 100, zone: 'neck', at: { x: 174, y: 126 } },
  { key: 'neckOpening', storage: 'custom', column: 'start', maxCm: 100, zone: 'neck', at: { x: 200, y: 168 } },
  { key: 'pocketDrop', storage: 'custom', column: 'end', maxCm: 100, zone: null, at: { x: 296, y: 408 } },
  { key: 'pocketWidth', storage: 'custom', column: 'end', maxCm: 50, zone: null, at: { x: 296, y: 444 } },
  { key: 'pocketLength', storage: 'custom', column: 'end', maxCm: 50, zone: null, at: { x: 296, y: 480 } },
  { key: 'jabzorLength', storage: 'custom', column: 'end', maxCm: 100, zone: null, at: { x: 222, y: 300 } },
  { key: 'jabzorWidth', storage: 'custom', column: 'end', maxCm: 30, zone: null, at: { x: 178, y: 300 } },
];

export const MEASUREMENT_LIBRARY_KEYS: readonly string[] = MEASUREMENT_LIBRARY.map((m) => m.key);

/** A shop's own measurement key: c_ and 3-16 letters or digits (the database checks the same). */
export const CUSTOM_FIELD_KEY_RE = /^c_[a-z0-9]{3,16}$/;

/** A key stored in measurements.custom: a library one stored there, or a shop's own. */
export function isCustomValueKey(key: string): boolean {
  return CUSTOM_FIELD_KEY_RE.test(key) || MEASUREMENT_LIBRARY.some((m) => m.key === key && m.storage === 'custom');
}
