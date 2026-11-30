import { useEffect, useMemo, useRef, useState } from 'react';
import type { Measurements } from '../../types';
import { FIELD_NOTE_MAX, fieldNoteOf, type MeasurementKey } from '../../constants/measurementFields';
import { fieldValue, withFieldValue, type TemplateField } from '../../constants/measurementTemplate';
import { displayUnitToCm, formatMeasurement, parseMeasurementInput, roundToQuarter, type MeasurementUnit } from '../../utils/measurementUnits';

/**
 * What the data and figure views share (seen-measurement-templates-task.md,
 * phases 3 and 4b): the template's fields in its order, the advanced ones
 * behind their button, a value typed as text ("20 3/4", "٢٠٫٧٥") and rounded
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
  showAdvanced?: boolean;
  onShowAdvancedChange?: (show: boolean) => void;
  /** Where this device remembers the advanced section (the same key as «بيانات ورسم»). */
  rememberKey?: string | null;
}

const readRemembered = (key: string | null | undefined) => {
  if (!key) return false;
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
};

export function useMeasurementInputs({ template, values, onChange, measurementUnit, readOnly = false, showAdvanced, onShowAdvancedChange, rememberKey }: MeasurementInputsOptions) {
  const entered = useMemo(() => template.filter((f) => f.slot > 0), [template]);
  const advancedKeys = useMemo(() => entered.filter((f) => f.tier === 'advanced').map((f) => f.key), [entered]);
  const fieldOf = useMemo(() => Object.fromEntries(entered.map((f) => [f.key, f])) as Record<string, TemplateField>, [entered]);

  const hasAdvancedValue = advancedKeys.some((k) => fieldValue(values, fieldOf[k]) > 0 || fieldNoteOf(values, k as MeasurementKey) !== '');
  const [ownAdvanced, setOwnAdvanced] = useState<boolean | null>(null);
  const [remembered] = useState(() => readRemembered(rememberKey));
  const advancedOpen = showAdvanced ?? ownAdvanced ?? (hasAdvancedValue || remembered);
  const setAdvancedOpen = (open: boolean) => {
    if (showAdvanced === undefined) setOwnAdvanced(open);
    onShowAdvancedChange?.(open);
    if (rememberKey) { try { localStorage.setItem(rememberKey, open ? '1' : '0'); } catch { /* no storage: this visit only */ } }
  };

  const shown = useMemo(() => entered.filter((f) => advancedOpen || f.tier !== 'advanced'), [entered, advancedOpen]);
  const [active, setActive] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const [focusNext, setFocusNext] = useState<string | null>(null);
  useEffect(() => {
    if (!focusNext) return;
    const el = inputs.current[focusNext];
    if (el) { el.focus(); el.select?.(); setFocusNext(null); }
  }, [focusNext, advancedOpen, shown]);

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
    setDrafts((d) => ({ ...d, [key]: text }));
    const parsed = parseMeasurementInput(text);
    if (parsed !== null) store(key, parsed);
  };
  /** Leaving a field: what was typed goes to the nearest quarter. */
  const leave = (key: string) => {
    const text = drafts[key];
    if (text !== undefined) {
      const parsed = parseMeasurementInput(text);
      if (parsed !== null && parsed > 0) {
        const quarter = roundToQuarter(parsed);
        if (quarter !== parsed) store(key, quarter);
      }
    }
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

  /** Enter: the next field in the template's order (Shift: the previous); past the last basic one, the advanced ones open. */
  const move = (key: string, step: 1 | -1) => {
    const order = shown.map((f) => f.key);
    const i = order.indexOf(key);
    const target = order[i + step];
    if (target) { setActive(target); setFocusNext(target); return; }
    if (step === 1 && !advancedOpen && advancedKeys.length) {
      setAdvancedOpen(true);
      setActive(advancedKeys[0]);
      setFocusNext(advancedKeys[0]);
    }
  };
  const onKeyDown = (key: string) => (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    leave(key);
    move(key, e.shiftKey ? -1 : 1);
  };

  return {
    entered, shown, advancedKeys, fieldOf, advancedOpen, setAdvancedOpen,
    active, setActive, inputs, display, valueOf, type, leave, noteOf, setNote, move, onKeyDown,
    advancedFilled: advancedKeys.filter((k) => valueOf(k) > 0).length,
  };
}
