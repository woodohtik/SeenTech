import React from 'react';
import type { Measurements } from '../../types';
import type { TemplateField } from '../../constants/measurementTemplate';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import { useMeasurementInputs } from './useMeasurementInputs';
import MeasurementFieldCard from './MeasurementFieldCard';

/**
 * The data view (seen-measurement-templates-task.md, phase 3): the fields
 * only, no drawing -- the fastest by keyboard. The template's order, one
 * column on a phone and two from 640px of its own width, every shown one
 * alike, Enter to the next, the numeric keypad on a phone.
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
  /** The required measurements left empty after a save was refused (a piece's page): each one's field is marked. Left out: nothing is marked. */
  invalid?: ReadonlySet<string>;
}

export default function MeasurementDataForm({
  values, onChange, measurementUnit, template, readOnly = false, showNotes = true, invalid,
}: MeasurementDataFormProps) {
  const inputs = useMeasurementInputs({
    template, values, onChange, measurementUnit, readOnly,
  });
  const card = (f: TemplateField) => (
    <MeasurementFieldCard key={f.key} field={f} inputs={inputs} measurementUnit={measurementUnit} idPrefix="mdata" readOnly={readOnly} showNotes={showNotes} invalid={invalid?.has(f.key)} />
  );
  return (
    <div className="@container w-full space-y-3" data-measurement-view="data">
      <div className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2">{inputs.entered.map(card)}</div>
    </div>
  );
}
