import { useGuardField } from './guard/MeasureGuard';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StickyNote } from 'lucide-react';
import { cn } from '../../lib/utils';
import { FIELD_NOTE_MAX } from '../../constants/measurementFields';
import { fieldLabel, type TemplateField } from '../../constants/measurementTemplate';
import { unitLabelKey, type MeasurementUnit } from '../../utils/measurementUnits';
import type { useMeasurementInputs } from './useMeasurementInputs';

/**
 * One measurement in the data and figure views (seen-measurement-templates-task.md,
 * phases 3 and 4b): its number and name above, the 48px field with its unit,
 * a star when required, and its note -- under the field in the data view,
 * behind a small button in the figure view so the drawing stays clear.
 */
export interface MeasurementFieldCardProps {
  field: TemplateField;
  inputs: ReturnType<typeof useMeasurementInputs>;
  measurementUnit: MeasurementUnit;
  idPrefix: string;
  readOnly?: boolean;
  showNotes?: boolean;
  /** 'inline': the note under the field; 'toggle': behind a button. */
  noteMode?: 'inline' | 'toggle';
  className?: string;
  style?: React.CSSProperties;
  /** Placed on the figure view's drawing (data-figure-card, for its layout checks). */
  onFigure?: boolean;
  /** Required and left empty after a save was refused: the field is marked. */
  invalid?: boolean;
}

export default function MeasurementFieldCard({
  field, inputs, measurementUnit, idPrefix, readOnly = false, showNotes = true, noteMode = 'inline', className, style, onFigure = false, invalid = false,
}: MeasurementFieldCardProps) {
  const { t, i18n } = useTranslation();
  const [noteOpen, setNoteOpen] = useState(false);
  // seen-measure-guard-task.md: an unusual number marked in its field.
  const guard = useGuardField(field.key, invalid);
  const label = fieldLabel(field, t, i18n.language);
  const id = `${idPrefix}-${field.key}`;
  const note = inputs.noteOf(field.key);
  const isActive = inputs.active === field.key;
  // The figure view's note opens on its button (and stays open while it holds text).
  const noteShown = showNotes && !readOnly && (noteMode === 'inline' || noteOpen);
  return (
    <div
      data-field={field.key}
      data-slot={field.slot}
      data-figure-card={onFigure ? '' : undefined}
      className={cn('relative flex flex-col gap-1.5 rounded-[8px] border bg-surface p-3', isActive ? 'border-brand' : 'border-border', className)}
      style={style}
    >
      <div className="flex min-w-0 items-start gap-2">
        <span aria-hidden="true" className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full font-heading text-sm font-bold tabular-nums',
          isActive ? 'bg-brand text-white' : 'bg-[#EBEDEF] text-content')}>{field.slot}</span>
        <label htmlFor={id} className="min-w-0 flex-1 break-words text-base font-medium leading-6 text-content">
          {label}
          {field.required && <span aria-hidden="true" className="ms-1 text-danger">*</span>}
        </label>
        {showNotes && !readOnly && noteMode === 'toggle' && (
          <button
            type="button"
            tabIndex={-1}
            aria-expanded={noteShown}
            aria-label={t('measurements.field_note_label', { name: label })}
            onClick={() => setNoteOpen((o) => !o)}
            className={cn('flex size-8 shrink-0 items-center justify-center rounded-[8px] text-content-muted hover:bg-surface-muted', note && 'text-brand')}
          >
            <StickyNote size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {readOnly ? (
          // Read only (the printed sheet, a saved customer): the value as text.
          <output id={id} className="flex h-12 min-w-0 flex-1 items-center justify-center rounded-[8px] border border-border font-heading text-lg font-bold text-content tabular-nums" dir="ltr">
            {inputs.valueOf(field.key) > 0 ? inputs.display(field.key) : '—'}
          </output>
        ) : (
        <span className="relative flex min-w-0 flex-1">
        <input
          id={id}
          ref={(el) => { inputs.inputs.current[field.key] = el; }}
          type="text"
          inputMode="decimal"
          enterKeyHint="next"
          dir="ltr"
          autoComplete="off"
          readOnly={readOnly}
          aria-required={field.required || undefined}
          aria-invalid={invalid || undefined}
          {...guard.inputProps}
          value={inputs.display(field.key)}
          placeholder="—"
          onFocus={(e) => { inputs.setActive(field.key); guard.onFocus(e.currentTarget.parentElement ?? e.currentTarget); }}
          onChange={(e) => inputs.type(field.key, e.target.value)}
          onBlur={() => inputs.leave(field.key)}
          onKeyDown={inputs.onKeyDown(field.key)}
          className={cn('h-12 min-w-0 flex-1 rounded-[8px] border border-[var(--seen-neutral-500)] bg-surface px-3 text-center font-heading text-lg font-bold text-content tabular-nums outline-none placeholder:text-content-muted/50 focus:border-brand focus:ring-2 focus:ring-brand/20', invalid && 'border-danger', guard.inputClass)}
        />
        {guard.mark}
        </span>
        )}
        <span className="shrink-0 text-sm font-medium text-content-muted">{t(unitLabelKey(measurementUnit))}</span>
      </div>
      {noteShown && (
        <div className={cn(noteMode === 'toggle' && 'absolute inset-x-0 top-full z-20 mt-1 rounded-[8px] border border-border bg-surface p-2 shadow-[var(--seen-shadow-float)]')}>
        <input
          type="text"
          dir="auto"
          aria-label={t('measurements.field_note_label', { name: label })}
          placeholder={t('measurements.field_note_optional')}
          maxLength={FIELD_NOTE_MAX}
          value={note}
          onChange={(e) => inputs.setNote(field.key, e.target.value)}
          onBlur={(e) => inputs.setNote(field.key, e.target.value.trim())}
          onKeyDown={inputs.onKeyDown(field.key)}
          className="h-10 w-full rounded-none border-0 border-b border-border bg-transparent px-0.5 text-base text-content outline-none placeholder:text-content-muted/70 focus:border-brand"
        />
        </div>
      )}
      {readOnly && note && <p className="text-sm text-content-muted">{note}</p>}
    </div>
  );
}
