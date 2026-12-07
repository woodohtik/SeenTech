import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import type { MeasurementSetKey } from '../../constants/measurementFields';
import { fieldLabel, missingRequired } from '../../constants/measurementTemplate';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';

/**
 * The shop's required measurements (seen-measurement-templates-task.md,
 * phase 2, item 7): before a save, `ok(values)` is false -- and says which
 * measurement is missing, by its name -- when a required one is empty. A
 * shop that marked none required: always true, as today.
 */
export function useRequiredMeasurements(set: MeasurementSetKey | string | null | undefined) {
  const { t, i18n } = useTranslation();
  const { error } = useToast();
  const { template } = useMeasurementTemplate(set === 'womens' ? 'womens' : 'thobe');
  const ok = (values: unknown): boolean => {
    if (!set) return true;
    const missing = missingRequired(template, values);
    if (!missing.length) return true;
    error(t('measurements.required_missing', { names: missing.map((f) => fieldLabel(f, t, i18n.language)).join('، ') }));
    return false;
  };
  /** The names of the required measurements still empty, without saying anything (a piece's state on the order). */
  const missing = (values: unknown): string[] => (set ? missingRequired(template, values).map((f) => fieldLabel(f, t, i18n.language)) : []);
  return { ok, missing };
}
