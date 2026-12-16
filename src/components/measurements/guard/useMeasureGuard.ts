import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GUARD_RELATIONS, type MeasurementSetKey } from '../../../constants/measurementFields';
import { fieldLabel, fieldValue, withFieldValue, type TemplateField } from '../../../constants/measurementTemplate';
import { useMeasurementTemplate } from '../../../hooks/useMeasurementTemplate';
import { displayUnitToCm, type MeasurementUnit } from '../../../utils/measurementUnits';
import { measurementWarnings, type GuardWarning } from '../../../utils/measurementGuard';

/**
 * The state of the measurement guard on one screen (seen-measure-guard-task.md,
 * phases 2 and 3): which fields were left, what was typed when a field kept
 * its cap, what was confirmed, the small window by a field and the window of
 * «موافق». The rules themselves: src/utils/measurementGuard.ts.
 *  - A field says its warning once it is left (not while typed in), or when
 *    its value is not the saved one (the voice, a change), or when it is the
 *    first of a relation whose other field is.
 *  - «الرقم صحيح» hides a field's warning until its number changes.
 *  - The save asks first (ask): the window lists every warning; «المقاسات
 *    صحيحة، احفظ» saves as it is, and fixing them all from it saves too.
 *  - customer: the customer's link -- its words, and the same rules.
 */
export interface MeasureGuardOptions {
  set: MeasurementSetKey | string | null | undefined;
  /** The template, when not the signed-in shop's (the customer's link). */
  template?: TemplateField[];
  values: unknown;
  /** The customer's measurements as saved when the screen opened. */
  saved?: unknown;
  unit: MeasurementUnit;
  onChange: (values: never) => void;
  /** What saves once the warnings are confirmed (the latest one is called). */
  onConfirm: () => void;
  audience?: 'staff' | 'customer';
  /** Whose measurements these are: another one, and what was left, typed or confirmed is forgotten (the new order's page). */
  subject?: string;
}

export type MeasureGuard = ReturnType<typeof useMeasureGuard>;

export function useMeasureGuard(options: MeasureGuardOptions) {
  const { set, template: given, values, saved, unit, onChange, audience = 'staff' } = options;
  const { t, i18n } = useTranslation();
  const setKey: MeasurementSetKey = set === 'womens' ? 'womens' : 'thobe';
  const { template } = useMeasurementTemplate(setKey, given);
  const fields = useMemo(() => template.filter((f) => f.slot > 0), [template]);
  const fieldOf = useMemo(() => Object.fromEntries(fields.map((f) => [f.key, f])) as Record<string, TemplateField>, [fields]);
  const labelOf = (key: string) => (fieldOf[key] ? fieldLabel(fieldOf[key], t, i18n.language) : key);

  const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set());
  const [editing, setEditing] = useState<string | null>(null);
  // cm of a number typed over the field's cap: the field keeps the cap (as today), the guard checks what was typed.
  const [typed, setTyped] = useState<Record<string, number>>({});
  // «الرقم صحيح»: the field's value (cm) when it was confirmed.
  const [kept, setKept] = useState<Record<string, number>>({});
  const [pop, setPop] = useState<{ key: string; anchor: HTMLElement } | null>(null);
  const [asking, setAsking] = useState(false);
  const [want, setWant] = useState<string | null>(null);
  const confirm = useRef(options.onConfirm);
  confirm.current = options.onConfirm;
  // Confirmed in the window: the save it starts is let through once (a form submits itself again).
  const passed = useRef(false);

  const [subject, setSubject] = useState(options.subject);
  if (subject !== options.subject) {
    setSubject(options.subject);
    setLeft(new Set()); setEditing(null); setTyped({}); setKept({}); setPop(null); setAsking(false); setWant(null);
  }

  const valueOf = (key: string) => (fieldOf[key] ? fieldValue(values, fieldOf[key]) : 0);
  // A typed number counts only while the field still holds the cap it was cut to.
  const liveTyped = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [key, cm] of Object.entries(typed)) if (fieldOf[key] && fieldValue(values, fieldOf[key]) === fieldOf[key].maxCm) out[key] = cm;
    return out;
  }, [typed, fieldOf, values]);

  const all = useMemo(
    () => measurementWarnings({ values, saved, unit, set: setKey, fields, t, labelOf, typed: liveTyped, audience }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- labelOf follows fields and the language
    [values, saved, unit, setKey, fields, t, i18n.language, liveTyped, audience],
  );

  const pick = (skip: string | null): Record<string, GuardWarning[]> => {
    const changed = (key: string) => !!fieldOf[key] && valueOf(key) !== (saved ? fieldValue(saved, fieldOf[key]) : 0);
    const inPlay = (key: string) => key !== skip && (left.has(key) || changed(key));
    const out: Record<string, GuardWarning[]> = {};
    for (const [key, list] of Object.entries(all)) {
      const current = liveTyped[key] ?? valueOf(key);
      if (kept[key] !== undefined && kept[key] === current) continue;
      if (inPlay(key)) { out[key] = list; continue; }
      // A relation's warning is on its first field: it comes when the other field is in play.
      const partners = GUARD_RELATIONS.filter((r) => r.key === key).map((r) => r.other);
      const relations = list.filter((w) => w.kind === 'relation');
      if (relations.length && partners.some(inPlay)) out[key] = relations;
    }
    return out;
  };
  const shown = pick(editing);
  const order = fields.map((f) => f.key);
  const keys = (w: Record<string, GuardWarning[]>) => order.filter((k) => w[k]);

  return {
    audience, unit, fieldOf, labelOf, shown, pending: keys(shown),
    typedOf: (key: string) => liveTyped[key],
    /** The number the field holds for the guard (cm): what was typed over the cap, else its value. */
    cmOf: (key: string) => liveTyped[key] ?? valueOf(key),
    pop, asking, want,
    /** Typing in a field: its warning waits until it is left. */
    editing: (key: string) => { setEditing(key); setPop((p) => (p?.key === key ? null : p)); },
    /** Leaving a field, with the number typed in it (the shop's unit) when there was one. */
    leave: (key: string, typedNumber: number | null) => {
      setEditing((e) => (e === key ? null : e));
      setLeft((s) => (s.has(key) ? s : new Set(s).add(key)));
      const field = fieldOf[key];
      if (!field || typedNumber === null) return;
      const cm = displayUnitToCm(typedNumber, unit);
      setTyped((m) => {
        const n = { ...m };
        if (cm > field.maxCm) n[key] = cm; else delete n[key];
        return n;
      });
    },
    /** The suggestion, in the shop's unit. */
    fix: (key: string, value: number) => {
      const field = fieldOf[key];
      if (!field) return;
      setTyped((m) => { const n = { ...m }; delete n[key]; return n; });
      setPop(null);
      // Written as the fields write it (useMeasurementInputs.store).
      const cm = displayUnitToCm(value, unit);
      onChange((field.storage === 'custom' ? withFieldValue(values as object, field, cm) : { ...(values as object), [key]: cm }) as never);
    },
    keep: (key: string) => {
      setKept((k) => ({ ...k, [key]: liveTyped[key] ?? valueOf(key) }));
      setPop(null);
    },
    open: (key: string, anchor: HTMLElement) => setPop({ key, anchor }),
    close: () => setPop(null),
    /** Before a save: true when there are warnings to confirm first (the window opens). */
    ask: () => {
      if (passed.current) { passed.current = false; return false; }
      const now = pick(null);
      if (!Object.keys(now).length) return false;
      setPop(null);
      setEditing(null);
      setAsking(true);
      return true;
    },
    /** The warnings one number would raise in its field (the voice, before it moves on): cm. */
    check: (key: string, cm: number) => measurementWarnings({ values: { ...(values as object), [key]: cm }, saved, unit, set: setKey, fields, t, labelOf, audience })[key] ?? [],
    /** The window's list: every warning, none waiting for its field to be left. */
    asked: () => { const now = pick(null); return { warnings: now, keys: keys(now) }; },
    confirmed: () => { setAsking(false); passed.current = true; confirm.current(); },
    back: () => { const first = keys(pick(null))[0] ?? null; setAsking(false); setWant(first); },
    wanted: () => setWant(null),
  };
}
