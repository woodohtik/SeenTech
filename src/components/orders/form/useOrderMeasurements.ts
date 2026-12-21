import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../contexts/ToastContext';
import { useMeasurementTemplate } from '../../../hooks/useMeasurementTemplate';
import { missingRequired } from '../../../constants/measurementTemplate';
import { saveCustomerMeasurements } from '../../../services/customerMeasurements';
import type { Measurements } from '../../../types';
import type { MeasurementUnit } from '../../../utils/measurementUnits';
import { useMeasureGuard } from '../../measurements/guard/useMeasureGuard';

const EMPTY: Measurements = {} as Measurements;

/**
 * The customer's measurements on the new order's page (seen-order-measure-inline-task.md, phase 2 د and ه). They are
 * the customer's, one set for every piece; what is typed waits here until «حفظ الطلب», which saves them on the
 * customer first and then makes the order -- no «موافق» of their own. Taken out of the piece's page that was
 * (OrderLineMeasurePage): the required ones stop the save and are marked, the unusual ones are asked about once.
 */
export function useOrderMeasurements({ customer, show, set, unit, onConfirm, onSaved }: {
  /** The chosen customer, their measurements read. */
  customer: { id: string; measurements?: Measurements | Record<string, any> | null } | null | undefined;
  /** The activity takes body measurements, and this staff member may see them. */
  show: boolean;
  set: string | null | undefined;
  unit: MeasurementUnit;
  /** The unusual ones confirmed: the save starts again. */
  onConfirm: () => void;
  onSaved: (customerId: string, measurements: Measurements) => void;
}) {
  const { t } = useTranslation();
  const { error: toastError } = useToast();
  const { template } = useMeasurementTemplate(set === 'womens' ? 'womens' : 'thobe');
  // By customer: choosing another and coming back finds what was typed for the first.
  const [typed, setTyped] = useState<Record<string, Measurements>>({});
  const [marked, setMarked] = useState<string | null>(null);
  const id = customer?.id ?? '';
  const saved = (customer?.measurements ?? EMPTY) as Measurements;
  const values = (id && typed[id]) || saved;
  const changed = show && !!id && JSON.stringify(values) !== JSON.stringify(saved);
  const setValues = (next: Measurements) => { if (id) setTyped((m) => ({ ...m, [id]: next })); };

  const invalid = useMemo(
    () => (marked && marked === id ? new Set(missingRequired(template, values).map((f) => f.key)) : undefined),
    [marked, id, template, values],
  );
  const guard = useMeasureGuard({ set, values, saved, unit, onChange: setValues as (v: never) => void, onConfirm, subject: id });

  // A required one left empty: the first one marked is gone to, once its tab is on screen.
  // A field marked for a warning is not an empty one: it has a number.
  const [goTo, setGoTo] = useState(0);
  useEffect(() => {
    if (goTo) document.querySelector<HTMLInputElement>('[data-measure-fields] input[aria-invalid="true"]:not([aria-describedby^="guard-why-"])')?.focus();
  }, [goTo]);

  /** Is a required one empty? Where the order has a piece, or where the measurements changed. `read`: the customer as read for the save, when the page had not got them yet. */
  const isMissing = (hasPiece: boolean, read?: { id: string; measurements?: unknown }) =>
    show && !!(read?.id ?? id) && (hasPiece || changed) && missingRequired(template, changed ? values : read?.measurements ?? values).length > 0;

  return {
    template, values, setValues, changed, invalid, guard, isMissing,
    /** Before the save: 'missing' (marked, the first gone to), 'asking' (the unusual ones' window is open), or 'ok'. */
    check: (hasPiece: boolean, read?: { id: string; measurements?: unknown }): 'ok' | 'missing' | 'asking' => {
      if (isMissing(hasPiece, read)) { setMarked(read?.id ?? id); setGoTo((n) => n + 1); return 'missing'; }
      return changed && guard.ask() ? 'asking' : 'ok';
    },
    /** On the customer, when they changed. 'failed': said, and no order is made. */
    save: async (): Promise<'same' | 'saved' | 'queued' | 'failed'> => {
      if (!changed) return 'same';
      try {
        const how = await saveCustomerMeasurements(id, values);
        onSaved(id, values);
        return how;
      } catch (err) {
        console.error(err);
        toastError(t('orders.measurements_update_failed'));
        return 'failed';
      }
    },
  };
}

export type OrderMeasurements = ReturnType<typeof useOrderMeasurements>;
