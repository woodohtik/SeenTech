import { useEffect } from 'react';
import { measurementSetFor } from '../../constants/measurementFields';
import type { GuideForm, GuideTab } from './firstOrderSteps';
import { reportGuideForm } from './guideState';

interface Input {
  customer: boolean;
  /** The first piece's line, as the form holds it. */
  line: { garmentType?: string; fabric?: string; serviceId?: string; price?: number | string } | undefined;
  /** The measurements on the page (the customer's, or as changed), and whether the page shows them. */
  measures: unknown;
  shown: boolean;
  set: string | null | undefined;
  /** The required measurements still empty, by name (useRequiredMeasurements' `missing`). */
  missing: (values: unknown) => string[];
  date: string | undefined;
  saved: boolean;
  setTab: (tab: GuideTab) => void;
}

/** A measurement written: a number above 0 in one of the activity's own fields (the preferences are not). */
export function hasMeasurement(values: unknown, set: string | null | undefined): boolean {
  const m = (values ?? {}) as Record<string, unknown>;
  return measurementSetFor(set).some(({ key }) => { const v = m[key]; return v !== '' && v != null && Number(v) > 0; });
}

/**
 * TailoringOrderForm tells the first order guide where the order is (seen-first-order-guide-task.md, plan 3):
 * one call in the form; the guide (over the pages) reads it. Reported only when something it reads changes.
 */
export function useFirstOrderGuideForm(i: Input): void {
  const form: GuideForm = {
    customer: i.customer,
    garment: !!i.line?.garmentType?.trim(),
    fabric: !!i.line?.fabric || !!i.line?.serviceId,
    measures: i.shown,
    measured: i.shown && hasMeasurement(i.measures, i.set),
    measuresRequired: i.shown && i.missing({}).length > 0,
    measuresMissing: i.shown ? i.missing(i.measures).length : 0,
    price: Number(i.line?.price || 0) > 0,
    date: !!i.date,
    saved: i.saved,
  };
  const sig = JSON.stringify(form);
  const { setTab } = i;
  useEffect(() => { reportGuideForm(JSON.parse(sig) as GuideForm, setTab); }, [sig, setTab]);
  useEffect(() => () => reportGuideForm(null, null), []);
}
