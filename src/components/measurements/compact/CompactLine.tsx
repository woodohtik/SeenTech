import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { fieldLabel, type TemplateField } from '../../../constants/measurementTemplate';
import { unitLabelKey, type MeasurementUnit } from '../../../utils/measurementUnits';
import type { useMeasurementInputs } from '../useMeasurementInputs';
import { NoteButton } from './CompactNote';
import { useGuardField } from '../guard/MeasureGuard';

export const fitId = (key: string) => `mfit-${key}`;

/** What a measurement's field is given in every compact view: the same typing, rounding and Enter as the customer's page (useMeasurementInputs). */
export function fitInputProps(inputs: ReturnType<typeof useMeasurementInputs>, field: TemplateField, invalid: boolean, guard?: ReturnType<typeof useGuardField>) {
  return {
    id: fitId(field.key),
    ref: (el: HTMLInputElement | null) => { inputs.inputs.current[field.key] = el; },
    type: 'text', inputMode: 'decimal', enterKeyHint: 'next', dir: 'ltr', autoComplete: 'off', placeholder: '—',
    'aria-required': field.required || undefined,
    'aria-invalid': invalid || undefined,
    // A warning adds its own marks (seen-measure-guard-task.md).
    ...guard?.inputProps,
    value: inputs.display(field.key),
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => { inputs.setActive(field.key); guard?.onFocus(e.currentTarget.parentElement ?? e.currentTarget); },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => inputs.type(field.key, e.target.value),
    onBlur: () => inputs.leave(field.key),
    onKeyDown: inputs.onKeyDown(field.key),
  } as const;
}

const FIELD = 'h-12 rounded-[10px] border bg-surface text-center font-heading text-lg font-bold text-content tabular-nums outline-none placeholder:text-content-muted/50 focus:border-brand focus:ring-2 focus:ring-brand/20';

/**
 * One measurement of a piece's page (seen-piece-measure-fit-screen-task.md,
 * phase 2). In one line, 52px: its number, its name (two lines when long,
 * never cut), its 48px field, the unit and the note's icon. `tall`, for a
 * narrow column: the name over the field, 68px, the field the column's width
 * with the note's icon at its end. A required measurement left empty after a
 * refused save is marked as on the customer's page.
 */
export function CompactLine({ field, inputs, measurementUnit, tall = false, roomy = false, invalid = false, onNote }: {
  field: TemplateField;
  inputs: ReturnType<typeof useMeasurementInputs>;
  measurementUnit: MeasurementUnit;
  tall?: boolean;
  /** A taller row («بيانات» over the box's height, ت4): the field is bigger. */
  roomy?: boolean;
  invalid?: boolean;
  onNote: (key: string, anchor: HTMLElement) => void;
}) {
  const { t, i18n } = useTranslation();
  const label = fieldLabel(field, t, i18n.language);
  const active = inputs.active === field.key;
  const star = field.required && <span aria-hidden="true" className="ms-0.5 text-danger">*</span>;
  const note = <NoteButton name={label} note={inputs.noteOf(field.key)} onOpen={(el) => onNote(field.key, el)} className={tall ? 'absolute inset-y-0 end-0 h-auto' : undefined} />;
  const border = invalid ? 'border-danger' : 'border-[var(--seen-neutral-500)]';
  const guard = useGuardField(field.key, invalid);

  if (tall) {
    return (
      <div data-fit-item="" data-field={field.key} data-slot={field.slot} className="flex min-h-[68px] min-w-0 flex-col justify-end gap-0.5">
        <label htmlFor={fitId(field.key)} className="text-sm font-semibold leading-[18px] text-content [overflow-wrap:anywhere]">
          <span aria-hidden="true" className={cn('tabular-nums', active ? 'text-brand' : 'text-content-muted')}>{field.slot}. </span>{label}{star}
        </label>
        <div className="relative">
          {/* The figure is typed left to right whatever the page's direction: the room for the icon is on the page's end side. */}
          <input {...fitInputProps(inputs, field, invalid, guard)} className={cn(FIELD, border, 'w-full', i18n.dir() === 'rtl' ? 'pl-10 pr-1' : 'pl-1 pr-10', guard.inputClass)} />
          {guard.mark}
          {note}
        </div>
      </div>
    );
  }
  return (
    <div data-fit-item="" data-field={field.key} data-slot={field.slot}
      className={cn('flex min-h-[52px] min-w-0 items-center gap-1.5 rounded-xl border bg-surface px-2', active ? 'border-brand' : 'border-border')}>
      <span aria-hidden="true" className={cn('grid size-[22px] shrink-0 place-items-center rounded-full font-heading text-sm font-bold tabular-nums', active ? 'bg-brand text-white' : 'bg-[#EBEDEF] text-content')}>{field.slot}</span>
      <label htmlFor={fitId(field.key)} data-fit-beside="" className="min-w-0 flex-1 text-sm font-semibold leading-tight text-content [overflow-wrap:anywhere]">{label}{star}</label>
      <span className={cn('relative shrink-0', roomy ? 'w-28' : 'w-24')}>
        <input {...fitInputProps(inputs, field, invalid, guard)} className={cn(FIELD, border, 'w-full px-1', roomy && 'h-14 text-xl', guard.inputClass)} />
        {guard.mark}
      </span>
      <span className="w-7 shrink-0 text-sm text-content-muted">{t(unitLabelKey(measurementUnit))}</span>
      {note}
    </div>
  );
}
