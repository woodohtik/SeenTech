import { measurementRows, measurementSetFor, type MeasurementSetKey } from '../constants/measurementFields';

/**
 * The warning before an order goes to cutting with measurements missing
 * (seen-full-live-audit-2026-12-02-task.md, M7; question 3: a warning that
 * names what is missing and lets the person go on, not a refusal).
 *
 * null: nothing to warn about -- the trade takes no body measurements, or
 * every measurement of the shop's list is recorded.
 */
export function missingMeasurementsNote(
  measurements: unknown,
  bodyMeasurements: string | null | undefined,
  t: (key: string, options?: Record<string, unknown>) => string,
): string | null {
  if (measurementSetFor(bodyMeasurements).length === 0) return null;
  const rows = measurementRows(measurements, true, bodyMeasurements as MeasurementSetKey);
  const missing = rows.filter((r) => !(r.value > 0));
  if (missing.length === 0) return null;
  if (missing.length === rows.length) return t('orders.cutting_no_measurements_none');
  const names = missing.map((r) => r.label ?? t(r.labelKey));
  const shown = names.slice(0, 6);
  const more = names.length - shown.length;
  return t(more > 0 ? 'orders.cutting_no_measurements_some_more' : 'orders.cutting_no_measurements_some', { list: shown.join('، '), more });
}
