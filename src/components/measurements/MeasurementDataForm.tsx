import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Measurements } from '../../types';
import type { TemplateField } from '../../constants/measurementTemplate';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import { useMeasurementInputs } from './useMeasurementInputs';
import MeasurementFieldCard from './MeasurementFieldCard';

/**
 * The data view (seen-measurement-templates-task.md, phase 3): the fields
 * only, no drawing -- the fastest by keyboard. The template's order, one
 * column on a phone and two from 640px of its own width, the advanced ones
 * behind the same button, Enter to the next, the numeric keypad on a phone.
 * The same props as «بيانات ورسم», so every screen that shows measurements
 * shows it without a change.
 */
export interface MeasurementDataFormProps {
  values: Measurements;
  onChange: (values: Measurements) => void;
  measurementUnit: MeasurementUnit;
  template: readonly TemplateField[];
  readOnly?: boolean;
  showNotes?: boolean;
  showAdvanced?: boolean;
  onShowAdvancedChange?: (show: boolean) => void;
  rememberAdvanced?: boolean;
  /** The device key that remembers the advanced section (shared with the other views). */
  rememberKey?: string;
}

export default function MeasurementDataForm({
  values, onChange, measurementUnit, template, readOnly = false, showNotes = true,
  showAdvanced, onShowAdvancedChange, rememberAdvanced = true, rememberKey = 'seen.measurements.showAdvanced',
}: MeasurementDataFormProps) {
  const { t } = useTranslation();
  const inputs = useMeasurementInputs({
    template, values, onChange, measurementUnit, readOnly, showAdvanced, onShowAdvancedChange,
    rememberKey: rememberAdvanced ? rememberKey : null,
  });
  const basic = inputs.entered.filter((f) => f.tier === 'basic');
  const advanced = inputs.entered.filter((f) => f.tier === 'advanced');
  const card = (f: TemplateField) => (
    <MeasurementFieldCard key={f.key} field={f} inputs={inputs} measurementUnit={measurementUnit} idPrefix="mdata" readOnly={readOnly} showNotes={showNotes} />
  );
  return (
    <div className="@container w-full space-y-3" data-measurement-view="data">
      <div className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2">{basic.map(card)}</div>
      {advanced.length > 0 && !readOnly && (
        <button
          type="button"
          aria-expanded={inputs.advancedOpen}
          onClick={() => inputs.setAdvancedOpen(!inputs.advancedOpen)}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--seen-neutral-500)] bg-surface px-4 text-base font-semibold text-content hover:bg-surface-muted @min-[640px]:w-auto"
        >
          <span>{inputs.advancedOpen ? t('measurements.advanced_hide') : t('measurements.advanced_show')}</span>
          <span className="rounded-full bg-surface-muted px-2 text-sm font-medium leading-6 text-content-muted tabular-nums">
            {inputs.advancedFilled > 0 ? t('measurements.advanced_filled', { count: inputs.advancedFilled }) : advanced.length}
          </span>
          <ChevronDown size={18} aria-hidden="true" className={cn('shrink-0 transition-transform motion-reduce:transition-none', inputs.advancedOpen && 'rotate-180')} />
        </button>
      )}
      {(inputs.advancedOpen || readOnly) && advanced.length > 0 && (
        <section aria-label={t('measurements.advanced_show')} className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2">
          {advanced.map(card)}
        </section>
      )}
    </div>
  );
}
