import React from 'react';
import { useTranslation } from 'react-i18next';
import { fieldLabel, fieldValue, type TemplateField } from '../../constants/measurementTemplate';
import { formatMeasurement, unitLabelKey, type MeasurementUnit } from '../../utils/measurementUnits';

/**
 * «مقاسات قديمة» (seen-measurements-default-view-fields-style-on-order-task.md,
 * phase 3 item 5): a measurement the shop turned off that this customer has a
 * value for. Shown, read only, under every view -- nothing is lost or
 * rewritten; the shop turns it on again from the settings.
 */
export function retiredWithValue(template: readonly TemplateField[], values: unknown): TemplateField[] {
  return template.filter((f) => f.slot === 0 && fieldValue(values, f) > 0);
}

export function RetiredMeasurements({ template, values, measurementUnit }: {
  template: readonly TemplateField[];
  values: unknown;
  measurementUnit: MeasurementUnit;
}) {
  const { t, i18n } = useTranslation();
  const retired = retiredWithValue(template, values);
  if (retired.length === 0) return null;
  return (
    <section aria-labelledby="retired-measurements" className="rounded-xl border border-border bg-surface-muted/40 p-3">
      <h3 id="retired-measurements" className="text-base font-semibold text-content">{t('measurements.retired_title')}</h3>
      <p className="mt-0.5 text-sm text-content-muted">{t('measurements.retired_hint')}</p>
      <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        {retired.map((f) => (
          <div key={f.key} className="flex items-baseline justify-between gap-3 text-sm" data-retired={f.key}>
            <dt className="text-content">{fieldLabel(f, t, i18n.language)}</dt>
            <dd className="m-0 font-semibold text-content tabular-nums">
              <bdi dir="ltr">{formatMeasurement(fieldValue(values, f), measurementUnit)}</bdi> {t(unitLabelKey(measurementUnit))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
