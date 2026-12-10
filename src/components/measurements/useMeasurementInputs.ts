import { useEffect, useMemo, useRef, useState } from 'react';
import type { Measurements } from '../../types';
import { FIELD_NOTE_MAX, fieldNoteOf, type MeasurementKey } from '../../constants/measurementFields';
import { fieldValue, withFieldValue, type TemplateField } from '../../constants/measurementTemplate';
import { displayUnitToCm, formatMeasurement, parseMeasurementInput, roundToQuarter, type MeasurementUnit } from '../../utils/measurementUnits';
import { useGuard } from './guard/MeasureGuard';

/**
 * What the data and figure views share (seen-measurement-templates-task.md,
 * phases 3 and 4b): the template's shown fields in its order (no advanced
 * section: seen-measurements-default-view-fields-style-on-order-task.md), a value typed as text ("20 3/4", "٢٠٫٧٥") and rounded
 * to the nearest quarter on leaving it, a note per field, Enter to the next
 * field in the template's order. Same rules as «بيانات ورسم», so switching
 * views changes nothing in the values.
 */
export interface MeasurementInputsOptions {
  template: readonly TemplateField[];
  values: Measurements;
  onChange: (values: Measurements) => void;
  measurementUnit: MeasurementUnit;
  readOnly?: boolean;
}

export function useMeasurementInputs({ template, values, onChange, measurementUnit, readOnly = false }: MeasurementInputsOptions) {
  const entered = useMemo(() => template.filter((f) => f.slot > 0), [template]);
  const shown = entered;
  const fieldOf = useMemo(() => Object.fromEntries(entered.map((f) => [f.key, f])) as Record<string, TemplateField>, [entered]);

  // seen-measure-guard-task.md: the screen's guard, when it has one -- told what is typed and when a field is left.
  const guard = useGuard();
  const [active, setActive] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const [focusNext, setFocusNext] = useState<string | null>(null);
  useEffect(() => {
    if (!focusNext) return;
    const el = inputs.current[focusNext];
    if (el) { el.focus(); el.select?.(); setFocusNext(null); }
  }, [focusNext, shown]);

  const valueOf = (key: string) => (fieldOf[key] ? fieldValue(values, fieldOf[key]) : 0);
  const display = (key: string) => (drafts[key] !== undefined ? drafts[key] : formatMeasurement(valueOf(key), measurementUnit));

  const store = (key: string, displayValue: number) => {
    const field = fieldOf[key];
    if (!field || readOnly) return;
    const cm = Math.min(displayUnitToCm(Math.max(0, displayValue), measurementUnit), field.maxCm);
    onChange(field.storage === 'custom' ? withFieldValue(values, field, cm) : ({ ...values, [key]: cm } as Measurements));
  };
  const type = (key: string, text: string) => {
    if (readOnly) return;
    guard?.editing(key);
    setDrafts((d) => ({ ...d, [key]: text }));
    const parsed = parseMeasurementInput(text);
    if (parsed !== null) store(key, parsed);
  };
  /** Leaving a field: what was typed goes to the nearest quarter. */
  const leave = (key: string) => {
    const text = drafts[key];
    const parsed = text !== undefined ? parseMeasurementInput(text) : null;
    if (parsed !== null && parsed > 0) {
      const quarter = roundToQuarter(parsed);
      if (quarter !== parsed) store(key, quarter);
    }
    // The number as typed, before the field's cap: the guard checks that one (445 for 44.5).
    guard?.leave(key, parsed !== null && parsed > 0 ? parsed : null);
    setDrafts((d) => { const n = { ...d }; delete n[key]; return n; });
  };

  const noteOf = (key: string) => fieldNoteOf(values, key as MeasurementKey);
  const setNote = (key: string, text: string) => {
    if (readOnly) return;
    const notes: Record<string, string> = { ...((values as { fieldNotes?: Record<string, string> }).fieldNotes || {}) };
    if ((notes[key] || '') === text) return;
    if (text) notes[key] = text.slice(0, FIELD_NOTE_MAX); else delete notes[key];
    onChange({ ...values, fieldNotes: Object.keys(notes).length ? notes : undefined } as Measurements);
  };

  /** Enter: the next field in the template's order (Shift: the previous). */
  const move = (key: string, step: 1 | -1) => {
    const order = shown.map((f) => f.key);
    const i = order.indexOf(key);
    const target = order[i + step];
    if (target) { setActive(target); setFocusNext(target); }
  };
  const onKeyDown = (key: string) => (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    leave(key);
    move(key, e.shiftKey ? -1 : 1);
  };

  return {
    entered, shown, fieldOf,
    active, setActive, inputs, display, valueOf, type, leave, noteOf, setNote, move, onKeyDown,
  };
}
