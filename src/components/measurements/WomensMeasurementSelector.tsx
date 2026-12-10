import { GuardSlot, useGuard } from './guard/MeasureGuard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import type { Measurements } from '../../types';
import { FIELD_NOTE_MAX } from '../../constants/measurementFields';
import { fieldLabel, fieldValue, resolveMeasurementTemplate, withFieldValue, type TemplateField } from '../../constants/measurementTemplate';
import DressArt, { DRESS_AT } from './DressArt';
import { cmToDisplayUnit, displayUnitToCm, parseMeasurementInput, unitLabelKey, type MeasurementUnit } from '../../utils/measurementUnits';

/**
 * Women's tailoring measurements (seen-open-verticals-task.md, wave 1,
 * question 2's default) -- the same props and habits as the thobe selector
 * (ThobeMeasurementSelector, which men's tailoring keeps, untouched):
 * numbered fields in two columns, ten basic and six behind «مقاسات متقدمة»,
 * a note per field (staff only), Enter to the next / Shift+Enter back,
 * centimetres or inches, and a dress drawing whose numbers light up with the
 * field in use. Values are stored in cm on the customer's same measurements.
 */
export interface WomensMeasurementSelectorProps {
  values: Measurements;
  onChange: (values: Measurements) => void;
  readOnly?: boolean;
  measurementUnit: MeasurementUnit;
  showNotes?: boolean;
  /** The shop's measurement template (seen-measurement-templates-task.md); left out: today's list. */
  template?: readonly TemplateField[];
  /** The required measurements left empty after a save was refused (a piece's page): each one's field is marked. Left out: nothing is marked. */
  invalid?: ReadonlySet<string>;
  /** The drawing stays in view while the fields scroll by (a piece's page). Left out: it is as it was. */
  stickyFigure?: boolean;
}

/** A measurement's key: the list's, or the shop template's own. */
type WomensMeasurementKey = string;
/** Today's list, when the shop's template is not given. */
const DEFAULT_TEMPLATE = resolveMeasurementTemplate([], 'womens');

export function WomensMeasurementSelector({
  values, onChange, readOnly = false, measurementUnit, showNotes = false,
  template = DEFAULT_TEMPLATE, invalid, stickyFigure = false,
}: WomensMeasurementSelectorProps) {
  const { t, i18n } = useTranslation();
  // The shop's measurements in its order (seen-measurement-templates-task.md).
  const { ORDER, FIELD_OF } = useMemo(() => {
    const entered = template.filter((f) => f.slot > 0);
    return {
      ORDER: entered.map((f) => f.key),
      FIELD_OF: Object.fromEntries(entered.map((f) => [f.key, f])) as Record<string, TemplateField>,
    };
  }, [template]);
  const valueOf = (_values: Measurements, key: WomensMeasurementKey) => (FIELD_OF[key] ? fieldValue(_values, FIELD_OF[key]) : 0);
  // By column and order only: every shown measurement alike.
  const womensFieldsInColumn = (column: 'start' | 'end') =>
    template.filter((f) => f.slot > 0 && f.column === column).map((f) => f.key);
  const label = (key: WomensMeasurementKey) => (FIELD_OF[key] ? fieldLabel(FIELD_OF[key], t, i18n.language) : key);

  const [active, setActive] = useState<WomensMeasurementKey | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<WomensMeasurementKey, string>>>({});
  const inputs = useRef<Partial<Record<WomensMeasurementKey, HTMLInputElement | null>>>({});
  const [focusNext, setFocusNext] = useState<WomensMeasurementKey | null>(null);
  useEffect(() => {
    if (focusNext && inputs.current[focusNext]) { inputs.current[focusNext]!.focus(); setFocusNext(null); }
  }, [focusNext]);

  const shown = ORDER;
  const unit = t(unitLabelKey(measurementUnit));

  const display = (key: WomensMeasurementKey) => {
    if (drafts[key] !== undefined) return drafts[key]!;
    const cm = valueOf(values, key);
    return cm > 0 ? String(cmToDisplayUnit(cm, measurementUnit)) : '';
  };

  const guard = useGuard();
  const commit = (key: WomensMeasurementKey) => {
    const text = drafts[key];
    const parsed = text === undefined ? null : parseMeasurementInput(text);
    // seen-measure-guard-task.md: the number as typed, before the field's cap.
    guard?.leave(key, parsed !== null && parsed > 0 ? parsed : null);
    if (text === undefined) return;
    setDrafts((d) => { const n = { ...d }; delete n[key]; return n; });
    if (parsed === null) return; // not a measurement: keep the stored value
    const cm = parsed > 0 ? Math.min(displayUnitToCm(parsed, measurementUnit), FIELD_OF[key].maxCm) : 0;
    onChange(withFieldValue(values, FIELD_OF[key], cm));
  };

  const move = (key: WomensMeasurementKey, step: 1 | -1) => {
    const i = shown.indexOf(key);
    const target = shown[i + step];
    if (target) { setActive(target); setFocusNext(target); }
  };

  const setNote = (key: WomensMeasurementKey, note: string) => {
    const notes = { ...(values.fieldNotes || {}) } as Record<string, string>;
    const text = note.slice(0, FIELD_NOTE_MAX);
    if (text) notes[key] = text; else delete notes[key];
    onChange({ ...values, fieldNotes: Object.keys(notes).length ? notes : undefined });
  };

  const fieldCard = (key: WomensMeasurementKey) => {
    const f = FIELD_OF[key];
    const id = `womens-field-${key}`;
    return (
      <div key={key}
        className={cn('flex flex-col gap-2 rounded-[8px] border bg-surface p-3 transition-colors', active === key ? 'border-brand' : 'border-border')}>
        <div className="flex min-w-0 items-start gap-2">
          <span aria-hidden="true" className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full font-heading text-sm font-bold tabular-nums',
            active === key ? 'bg-brand text-white' : 'bg-[#EBEDEF] text-content')}>{f.slot}</span>
          <label htmlFor={id} className="min-w-0 flex-1 break-words text-base font-medium leading-6 text-content">
            {label(key)}
            {f.required && <span aria-hidden="true" className="ms-1 text-danger">*</span>}
          </label>
        </div>
        <div className="flex items-center gap-2">
          <GuardSlot k={key} invalid={!!invalid?.has(key)} className="relative flex min-w-0 flex-1">
          <input
            id={id}
            ref={(el) => { inputs.current[key] = el; }}
            type="text"
            inputMode="decimal"
            dir="ltr"
            autoComplete="off"
            readOnly={readOnly}
            aria-required={f.required || undefined}
            aria-invalid={invalid?.has(key) || undefined}
            value={display(key)}
            onFocus={() => setActive(key)}
            onChange={(e) => { setDrafts((d) => ({ ...d, [key]: e.target.value })); guard?.editing(key); }}
            onBlur={() => commit(key)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              commit(key);
              move(key, e.shiftKey ? -1 : 1);
            }}
            className={cn('h-12 min-w-0 flex-1 rounded-[8px] border border-border bg-surface px-3 text-lg font-bold text-content tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/20', invalid?.has(key) && 'border-danger')}
          />
          </GuardSlot>
          <span className="shrink-0 text-sm font-medium text-content-muted">{unit}</span>
        </div>
        {showNotes && !readOnly && (
          <input
            type="text"
            aria-label={t('measurements.field_note_label', { name: label(key) })}
            placeholder={t('measurements.field_note_placeholder')}
            maxLength={FIELD_NOTE_MAX}
            value={(values.fieldNotes?.[key] as string) || ''}
            onChange={(e) => setNote(key, e.target.value)}
            className="h-11 rounded-[8px] border border-border bg-surface-muted/50 px-3 text-sm text-content outline-none focus:border-brand"
          />
        )}
        {readOnly && values.fieldNotes?.[key] && <p className="text-sm text-content-muted">{values.fieldNotes[key]}</p>}
      </div>
    );
  };

  const column = (side: 'start' | 'end') => (
    <div className="flex flex-col gap-3">
      {womensFieldsInColumn(side).map(fieldCard)}
    </div>
  );

  return (
    <div className="@container space-y-4" data-measurement-set="womens">
      <div className="grid grid-cols-1 gap-4 @[760px]:grid-cols-[1fr_220px_1fr]">
        <div className="order-2 @[760px]:order-1">{column('start')}</div>
        <figure className={cn('order-1 @[760px]:order-2 m-0 mx-auto w-full max-w-[220px]', stickyFigure && '@[760px]:sticky @[760px]:top-0 @[760px]:self-start')} aria-label={t('measurements.womens_figure')}>
          <DressFigure active={active} shown={shown} slotOf={(key) => FIELD_OF[key]?.slot ?? 0} />
        </figure>
        <div className="order-3">{column('end')}</div>
      </div>
    </div>
  );
}

/** A simple dress, the same line style as the thobe's drawing; each field's number on it. */
function DressFigure({ active, shown, slotOf }: { active: WomensMeasurementKey | null; shown: WomensMeasurementKey[]; slotOf: (key: string) => number }) {
  return (
    <svg viewBox="0 0 100 100" className="w-full h-auto text-content-muted" aria-hidden="true">
      <DressArt />
      {shown.map((key) => {
        // A list key has its place on the dress; a shop's own has none (seen-measurement-templates-task.md).
        const at = DRESS_AT[key];
        if (!at) return null;
        const on = active === key;
        return (
          <g key={key}>
            <circle cx={at.x} cy={at.y} r={on ? 4.2 : 3.4} fill={on ? 'var(--brand, #1F6FEB)' : '#fff'} stroke={on ? 'none' : 'currentColor'} strokeWidth="0.5" />
            <text x={at.x} y={at.y + 1.3} textAnchor="middle" fontSize="3.6" fontWeight="700" fill={on ? '#fff' : '#1b1f24'}>{slotOf(key)}</text>
          </g>
        );
      })}
    </svg>
  );
}
