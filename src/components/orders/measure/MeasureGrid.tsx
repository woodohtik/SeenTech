import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StickyNote } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useElementSize } from '../../../lib/useElementSize';
import { FIELD_NOTE_MAX } from '../../../constants/measurementFields';
import { fieldLabel, type TemplateField } from '../../../constants/measurementTemplate';
import { unitLabelKey, type MeasurementUnit } from '../../../utils/measurementUnits';
import type { useMeasurementInputs } from '../../measurements/useMeasurementInputs';
import { OrderWindow } from '../form/OrderWindow';
import { inputClass } from '../form/formClasses';
import { gridPages, gridRows } from './measureLayout';

export interface MeasureGridHandle {
  /** Opens the page that holds a measurement and puts the focus in its field. */
  show: (key: string) => void;
}

/**
 * seen-quick-start-and-no-scroll-order-task.md, phase 4: the measurements as a
 * grid of small fields -- a name, a 48px field, the unit as the empty field's
 * hint. It shows the whole rows its box holds; what is left is a press away in
 * the switch above it («الأساسية» / «الإضافية»), in the template's order, so
 * nothing sits under a scroll whatever the shop's template or the window.
 *
 * The same values and rules as the other views (useMeasurementInputs): typed
 * as text, rounded to the quarter on leaving, Enter to the next one in the
 * template's order -- opening its page when it is on another. A measurement's
 * note: the button at the row's end, for the one last typed in; one with a
 * note carries a small mark.
 */
export function MeasureGrid({
  ref, inputs, fields, noteFields = fields, measurementUnit, cols, numbered = false, invalid, showNotes = true, rows, idPrefix = 'mline', className,
}: {
  ref?: React.Ref<MeasureGridHandle>;
  inputs: ReturnType<typeof useMeasurementInputs>;
  /** The measurements typed here, in the template's order. */
  fields: readonly TemplateField[];
  /** The measurements whose note the button opens (with the ones typed on the drawing). */
  noteFields?: readonly TemplateField[];
  measurementUnit: MeasurementUnit;
  cols: number;
  /** Each name after its number, where the drawing shows the numbers (the dress). */
  numbered?: boolean;
  /** The required ones left empty, after «موافق» refused. */
  invalid?: ReadonlySet<string>;
  showNotes?: boolean;
  /** A fixed number of rows instead of what the box holds (tests). */
  rows?: number;
  idPrefix?: string;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  // Hidden (another tab is open) it measures nothing: it keeps the rows it last had.
  const size = useElementSize(box, undefined, true);
  const pages = gridPages(fields, (rows ?? gridRows(size.h)) * cols);
  const [page, setPage] = useState(0);
  const at = Math.min(page, pages.length - 1);
  const [want, setWant] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const unit = t(unitLabelKey(measurementUnit));
  const name = (f: TemplateField) => fieldLabel(f, t, i18n.language);

  const show = (key: string) => {
    const i = pages.findIndex((p) => p.some((f) => f.key === key));
    if (i < 0) return;
    setPage(i);
    inputs.setActive(key);
    setWant(key);
  };
  useImperativeHandle(ref, () => ({ show }));
  const fieldRefs = inputs.inputs;
  useEffect(() => {
    if (!want) return;
    const el = fieldRefs.current[want];
    if (!el) return;
    el.focus();
    el.select?.();
    setWant(null);
  }, [want, at, fieldRefs]);

  /** Enter: the next measurement in the template's order (Shift: the one before), wherever it is. */
  const onKeyDown = (key: string) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    inputs.leave(key);
    const step = e.shiftKey ? -1 : 1;
    const order = inputs.shown.map((f) => f.key);
    const next = order[order.indexOf(key) + step];
    if (!next) return;
    if (fields.some((f) => f.key === next)) show(next); else inputs.move(key, step);
  };

  const noteField = showNotes ? noteFields.find((f) => f.key === inputs.active) ?? null : null;
  const tierName = (i: number, count: number) => (
    i === 0 ? t('orders.fit.tier_basic', { count })
      : pages.length === 2 ? t('orders.fit.tier_more', { count })
        : t('orders.fit.tier_more_n', { n: i, count })
  );

  return (
    <div className={cn('flex min-h-0 flex-col gap-2', className)} data-measure-grid="">
      <div className="flex shrink-0 items-center gap-2">
        {pages.length > 1 ? (
          <div role="group" aria-label={t('orders.fit.tiers_label')} data-measure-tiers=""
            className="grid min-w-0 flex-1 gap-1 rounded-xl bg-surface-muted p-1" style={{ gridTemplateColumns: `repeat(${pages.length}, minmax(0, 1fr))` }}>
            {pages.map((p, i) => (
              <button key={i} type="button" aria-pressed={i === at} onClick={() => setPage(i)}
                className={cn('min-h-10 truncate px-2 text-sm font-bold transition-colors motion-reduce:transition-none',
                  i === at ? 'bg-surface text-brand shadow-sm' : 'text-content-muted hover:text-content',
                  invalid && p.some((f) => invalid.has(f.key)) && 'text-danger')}>
                {tierName(i, p.length)}
              </button>
            ))}
          </div>
        ) : (
          <p className="m-0 min-w-0 flex-1 truncate text-sm font-bold text-content-muted">{t('measurements.figure_unit', { unit })}</p>
        )}
        {showNotes && (
          <button type="button" data-measure-note="" disabled={!noteField} onClick={() => setNoteOpen(true)} aria-haspopup="dialog"
            aria-label={noteField ? t('measurements.field_note_label', { name: name(noteField) }) : t('measurements.field_note_optional')}
            title={noteField ? t('measurements.field_note_label', { name: name(noteField) }) : undefined}
            className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-surface text-content hover:border-brand disabled:opacity-40">
            <StickyNote size={18} aria-hidden="true" />
            {noteField && inputs.noteOf(noteField.key) !== '' && <span aria-hidden="true" className="absolute -end-1 -top-1 size-3 rounded-full bg-brand" />}
          </button>
        )}
      </div>

      <div ref={box} className="min-h-0 flex-1 overflow-hidden" data-measure-grid-box="">
        <div className="grid gap-x-2.5 gap-y-2" data-measure-grid-rows="" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {pages[at].map((f) => {
            const id = `${idPrefix}-${f.key}`;
            const label = name(f);
            const bad = !!invalid?.has(f.key);
            return (
              <div key={f.key} data-field={f.key} className="min-w-0">
                <label htmlFor={id} title={label} className="mb-1 flex h-5 items-center gap-1 text-sm font-medium leading-5 text-content">
                  {numbered && <span aria-hidden="true" className="shrink-0 tabular-nums text-content-muted">{f.slot}.</span>}
                  <span className="truncate">{label}</span>
                  {f.required && <span aria-hidden="true" className="shrink-0 text-danger">*</span>}
                  {showNotes && inputs.noteOf(f.key) !== '' && <StickyNote size={12} aria-hidden="true" data-has-note="" className="shrink-0 text-brand" />}
                </label>
                <input
                  id={id}
                  ref={(el) => { fieldRefs.current[f.key] = el; }}
                  type="text" inputMode="decimal" enterKeyHint="next" dir="ltr" autoComplete="off"
                  aria-required={f.required || undefined}
                  aria-invalid={bad || undefined}
                  value={inputs.display(f.key)}
                  placeholder={unit}
                  onFocus={() => inputs.setActive(f.key)}
                  onChange={(e) => inputs.type(f.key, e.target.value)}
                  onBlur={() => inputs.leave(f.key)}
                  onKeyDown={onKeyDown(f.key)}
                  className={cn('h-12 w-full min-w-0 rounded-xl border bg-surface px-2 text-center font-heading text-lg font-bold tabular-nums text-content outline-none',
                    'placeholder:text-sm placeholder:font-medium placeholder:text-content-muted/60 focus:border-brand focus:ring-2 focus:ring-brand/20',
                    bad ? 'border-danger' : 'border-border')}
                />
              </div>
            );
          })}
        </div>
      </div>

      {showNotes && (
        <OrderWindow open={noteOpen && !!noteField} onClose={() => setNoteOpen(false)} name="measure-note"
          title={noteField ? t('measurements.field_note_label', { name: name(noteField) }) : ''}>
          {noteField && (
            <input
              type="text" dir="auto" maxLength={FIELD_NOTE_MAX}
              aria-label={t('measurements.field_note_label', { name: name(noteField) })}
              placeholder={t('measurements.field_note_optional')}
              value={inputs.noteOf(noteField.key)}
              onChange={(e) => inputs.setNote(noteField.key, e.target.value)}
              className={cn(inputClass, 'h-12')}
            />
          )}
        </OrderWindow>
      )}
    </div>
  );
}

export default MeasureGrid;
