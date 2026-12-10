import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Measurements } from '../../types';
import type { MeasurementSetKey } from '../../constants/measurementFields';
import { fieldLabel, type TemplateField } from '../../constants/measurementTemplate';
import { formatMeasurement, unitLabelKey, type MeasurementUnit } from '../../utils/measurementUnits';
import { useMeasurementInputs } from './useMeasurementInputs';
import { useGuardField } from './guard/MeasureGuard';
import MeasurementFieldCard from './MeasurementFieldCard';
import ThobeFigureArt from './ThobeFigureArt';
import ThobeFigureBoard from './ThobeFigureBoard';
import { STYLE_ZONES } from './figureStyleZones';
import { ZoneMarks, ZoneShapes, type FigureStyleZones } from './ThobeStyleZones';
import DressFigureCards from './DressFigureCards';
import FigureDims from './FigureDims';
import DressArt, { DRESS_AT } from './DressArt';
import { THOBE_VIEW, thobeFieldAt, thobeFieldGeometry } from './figureGeometry';
import { spreadPoints } from './figureLayout';
import { useElementWidth } from './useElementWidth';
import { chosenStyleGroups, StyleCalloutStage, StylePrefsStrip } from './StyleCallouts';
import { CALLOUT, calloutsFit } from './styleCalloutLayout';

/**
 * The figure view: the drawing is the screen, each measurement written on
 * the part it measures, like the paper the tailor fills by hand
 * (seen-measurement-templates-task.md, phase 4b; seen-figure-template-thobe-redesign-task.md).
 *
 *   * The thobe, from 640px of its own width: each measurement's box on its
 *     part with its measuring line (ThobeFigureBoard), typed straight in;
 *     under the drawing, the active one's description and its note.
 *   * Narrower: the drawing full width (up to 420) with a 44px number on each
 *     part -- its value once it has one -- and one input bar under it.
 *   * The dress keeps its cards beside the drawing (DressFigureCards) until
 *     its own task.
 *   * A measurement with no place on the drawing (a shop's own, not tied to
 *     a part): under it, in «مقاسات إضافية».
 *   * Tab and Enter follow the template's order, never the drawing's.
 *   * Read only: the values on their places -- the paper.
 *   * The thobe's chosen tailoring options (seen-thobe-tap-style-prefs-task.md,
 *     7 December): cards on both sides of the wide thobe with an arrow from
 *     each one's place, when the box has room for the 640px thobe and a
 *     column each side; one line under the thobe when it has not.
 */
export interface MeasurementFigureFormProps {
  values: Measurements;
  onChange: (values: Measurements) => void;
  measurementUnit: MeasurementUnit;
  template: readonly TemplateField[];
  setKey?: MeasurementSetKey;
  readOnly?: boolean;
  showNotes?: boolean;
  /** A fixed width instead of the element's own (tests). */
  layoutWidth?: number;
  /** The thobe's parts to press (seen-thobe-tap-style-prefs-task.md, phase 3). */
  styleZones?: FigureStyleZones;
  /** The required measurements left empty after a save was refused (a piece's page): each one's field is marked. Left out: nothing is marked. */
  invalid?: ReadonlySet<string>;
}

const THOBE_WIDE_FROM = 640;
const DRESS_WIDE_FROM = 768;

export default function MeasurementFigureForm({
  values, onChange, measurementUnit, template, setKey = 'thobe', readOnly = false, showNotes = true,
  layoutWidth, styleZones, invalid,
}: MeasurementFigureFormProps) {
  const { t, i18n } = useTranslation();
  const inputs = useMeasurementInputs({
    template, values, onChange, measurementUnit, readOnly,
  });
  const box = useRef<HTMLDivElement>(null);
  const width = useElementWidth(box, layoutWidth);
  const dress = setKey === 'womens';
  const zones = readOnly || dress ? undefined : styleZones;
  const wide = width >= (dress ? DRESS_WIDE_FROM : THOBE_WIDE_FROM);

  const atOf = (f: TemplateField) => (dress ? (f.kind === 'builtin' ? DRESS_AT[f.key] ?? null : null) : thobeFieldAt(f));
  // Every shown measurement is on the drawing (or under it, with no place there).
  const visible = inputs.entered;
  const onFigure = visible.filter((f) => atOf(f));
  const extra = visible.filter((f) => !atOf(f));
  const label = (f: TemplateField) => fieldLabel(f, t, i18n.language);
  const activeField = inputs.active ? inputs.fieldOf[inputs.active] : null;
  const focusField = (key: string) => { inputs.setActive(key); inputs.inputs.current[key]?.focus(); };

  // On a phone the bar always holds one field: the active one, else the first.
  const barField = activeField && onFigure.includes(activeField) ? activeField : onFigure[0];
  // seen-measure-guard-task.md: the phone bar's field marked like any other.
  const barGuard = useGuardField(barField?.key ?? '', !!barField && !!invalid?.has(barField.key));
  const [focusBar, setFocusBar] = useState(false);
  useEffect(() => {
    if (!focusBar || !barField) return;
    inputs.inputs.current[barField.key]?.focus();
    setFocusBar(false);
  }, [focusBar, barField, inputs.inputs]);

  const card = (f: TemplateField, style?: React.CSSProperties, extraClass?: string) => (
    <MeasurementFieldCard
      key={f.key} field={f} inputs={inputs} measurementUnit={measurementUnit} idPrefix="mfig"
      readOnly={readOnly} showNotes={showNotes} noteMode="toggle" style={style} className={extraClass} onFigure={!!style} invalid={invalid?.has(f.key)}
    />
  );
  const unitLine = (
    <p className="text-center text-sm text-content-muted">{t('measurements.figure_unit', { unit: t(unitLabelKey(measurementUnit)) })}</p>
  );

  let figure: React.ReactNode = null;
  if (width > 0 && wide && dress) {
    figure = <DressFigureCards width={width} onFigure={onFigure} atOf={atOf} activeKey={inputs.active} card={card} />;
  } else if (width > 0 && wide) {
    // The chosen options' cards go beside the thobe when it keeps its 640px with a column each side.
    const chosen = zones ? chosenStyleGroups(zones) : [];
    const beside = !!zones && chosen.length > 0 && calloutsFit(width, THOBE_WIDE_FROM);
    const boardWidth = beside
      ? Math.min(800, width - 2 * (CALLOUT.sideMin + CALLOUT.gutter))
      : Math.min(800, Math.max(THOBE_WIDE_FROM, width));
    const board = (
        <ThobeFigureBoard
          width={boardWidth}
          idPrefix="mfig"
          styleZones={zones && beside ? { ...zones, leads: chosen } : zones}
          readOnly={readOnly}
          activeKey={inputs.active}
          onPick={focusField}
          fields={onFigure.map((f) => ({
            field: f, label: label(f), value: readOnly ? (inputs.valueOf(f.key) > 0 ? formatMeasurement(inputs.valueOf(f.key), measurementUnit) : '') : inputs.display(f.key),
            filled: inputs.valueOf(f.key) > 0, hasNote: showNotes && inputs.noteOf(f.key) !== '', missing: !!invalid?.has(f.key),
          }))}
          chipProps={(key) => ({
            inputRef: (el) => { inputs.inputs.current[key] = el; },
            onFocus: () => inputs.setActive(key),
            onChange: (text) => inputs.type(key, text),
            onBlur: () => inputs.leave(key),
            onKeyDown: inputs.onKeyDown(key),
          })}
        />
    );
    figure = (
      <div className="space-y-2">
        {unitLine}
        {zones && beside ? <StyleCalloutStage zones={zones} figureWidth={boardWidth}>{board}</StyleCalloutStage> : board}
        {zones && !beside && <StylePrefsStrip zones={zones} className="mx-auto max-w-[800px]" />}
        {!readOnly && (
          // The active measurement's description and note (question 4); the same height empty, so the page never jumps.
          <div className="mx-auto min-h-[104px] max-w-[800px] rounded-[8px] border border-border bg-surface p-3" role="status" aria-live="polite">
            {activeField && (
              <div className="space-y-2">
                <p className="text-base font-semibold text-content">
                  <span className="tabular-nums">{activeField.slot}. </span>{label(activeField)}
                </p>
                {activeField.kind === 'builtin' && (
                  <p className="text-sm text-content-muted">{t(`measurements.part_hint.${activeField.key}`, '')}</p>
                )}
                {showNotes && (
                  <input
                    type="text" dir="auto" maxLength={80}
                    aria-label={t('measurements.field_note_label', { name: label(activeField) })}
                    placeholder={t('measurements.field_note_placeholder', '')}
                    value={inputs.noteOf(activeField.key)}
                    onFocus={() => inputs.setActive(activeField.key)}
                    onChange={(e) => inputs.setNote(activeField.key, e.target.value)}
                    className="h-12 w-full rounded-[8px] border border-[var(--seen-neutral-500)] bg-surface px-3 text-base text-content outline-none focus:border-brand"
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  } else if (width > 0) {
    const dw = Math.min(width, 420);
    const view = dress ? { w: 100, h: 100 } : THOBE_VIEW;
    const dh = (dw * view.h) / view.w;
    const scale = dw / view.w;
    const origin = new Map(onFigure.map((f) => [f.key, { x: atOf(f)!.x * scale, y: atOf(f)!.y * scale }]));
    // The part marks spread with the numbers, so neither sits on the other.
    const markAt = (z: typeof STYLE_ZONES[number]) => ({ key: `mark:${z.part}`, x: z.mark.x * scale, y: z.mark.y * scale });
    const spread = spreadPoints([...onFigure.map((f) => ({ key: f.key, ...origin.get(f.key)! })), ...(zones ? STYLE_ZONES.filter((z) => zones.parts.includes(z.part)).map(markAt) : [])], 44);
    const points = spread.filter((p) => !p.key.startsWith('mark:'));
    const markPositions = Object.fromEntries(spread.filter((p) => p.key.startsWith('mark:')).map((p) => [p.key.slice(5), { x: p.x, y: p.y }]));
    figure = (
      <div className="space-y-3" data-figure-layout="phone">
        {!dress && unitLine}
        <div className="relative mx-auto" style={{ width: dw, height: dh }} dir="ltr">
          {dress ? (
            <svg viewBox="0 0 100 100" width={dw} height={dh} className="text-content-muted" aria-hidden="true"><DressArt /></svg>
          ) : (
            <ThobeFigureArt className="absolute inset-0 h-full w-full" dimmed={!!activeField && !readOnly} styleValues={zones?.values}>
              {zones && <ZoneShapes parts={zones.parts} active={zones.active} onPick={zones.onPick} />}
              <FigureDims
                activeKey={readOnly ? null : barField?.key ?? null}
                readOnly={readOnly}
                showLeads={false}
                items={onFigure.flatMap((f) => {
                  const g = thobeFieldGeometry(f);
                  return g ? [{ key: f.key, geometry: g, filled: inputs.valueOf(f.key) > 0 }] : [];
                })}
              />
            </ThobeFigureArt>
          )}
          {/* A number moved off its part keeps a dotted lead back to it. */}
          <svg className="pointer-events-none absolute inset-0" width={dw} height={dh} aria-hidden="true">
            {points.map((p) => {
              const o = origin.get(p.key)!;
              return Math.hypot(p.x - o.x, p.y - o.y) > 12
                ? <line key={p.key} x1={o.x} y1={o.y} x2={p.x} y2={p.y} stroke="var(--seen-neutral-500, #82888F)" strokeWidth={1.2} strokeDasharray="2 4" />
                : null;
            })}
          </svg>
          {points.map((p) => {
            const f = inputs.fieldOf[p.key];
            const value = inputs.valueOf(p.key);
            const on = barField?.key === p.key && !readOnly;
            return (
              <button
                key={p.key}
                type="button"
                aria-label={label(f)}
                aria-pressed={on}
                disabled={readOnly}
                onClick={() => { inputs.setActive(p.key); setFocusBar(true); }}
                className="absolute flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                style={{ left: p.x, top: p.y }}
              >
                <span aria-hidden="true" dir="ltr" className={cn('flex h-7 min-w-7 items-center justify-center rounded-full border-[1.5px] px-1.5 text-sm font-semibold tabular-nums',
                  on ? 'border-brand bg-brand text-white'
                    : value > 0 ? 'min-w-10 border-brand bg-[#DAF1FF] text-brand' : invalid?.has(p.key) ? 'border-danger bg-surface text-danger' : 'border-[var(--seen-ink-900)] bg-surface text-content')}>
                  {value > 0 ? formatMeasurement(value, measurementUnit) : f.slot}
                </span>
              </button>
            );
          })}
          {zones && <ZoneMarks {...zones} width={dw} positions={markPositions} />}
        </div>
        {zones && <StylePrefsStrip zones={zones} />}
        {!readOnly && barField && (
          // One input bar under the drawing; it stays above the keyboard (sticky at the bottom of its screen).
          <div className="sticky bottom-0 z-10 flex items-end gap-2 rounded-[8px] border border-border bg-surface p-2 shadow-[var(--seen-shadow-float)]">
            <button type="button" aria-label={t('measurements.figure_prev')} onClick={() => inputs.move(barField.key, -1)}
              className="flex size-12 shrink-0 items-center justify-center rounded-[8px] border border-border text-content"><ChevronRight size={20} aria-hidden="true" /></button>
            <div className="min-w-0 flex-1">
              <label htmlFor={`mfig-${barField.key}`} className="block truncate text-sm font-medium text-content">
                <span aria-hidden="true" className="tabular-nums">{barField.slot}. </span>{label(barField)}
                {barField.required && <span aria-hidden="true" className="ms-1 text-danger">*</span>}
              </label>
              <div className="flex items-center gap-2">
                <span className="relative flex min-w-0 flex-1">
                <input
                  id={`mfig-${barField.key}`}
                  ref={(el) => { inputs.inputs.current[barField.key] = el; }}
                  type="text" inputMode="decimal" enterKeyHint="next" dir="ltr" autoComplete="off"
                  aria-required={barField.required || undefined}
                  aria-invalid={invalid?.has(barField.key) || undefined}
                  {...barGuard.inputProps}
                  value={inputs.display(barField.key)}
                  placeholder="—"
                  onFocus={(e) => { inputs.setActive(barField.key); barGuard.onFocus(e.currentTarget.parentElement ?? e.currentTarget); }}
                  onChange={(e) => inputs.type(barField.key, e.target.value)}
                  onBlur={() => inputs.leave(barField.key)}
                  onKeyDown={inputs.onKeyDown(barField.key)}
                  className={cn('h-12 w-full min-w-0 rounded-[8px] border border-[var(--seen-neutral-500)] bg-surface px-3 text-center text-lg font-bold tabular-nums outline-none focus:border-brand', barGuard.inputClass)}
                />
                {barGuard.mark}
                </span>
                <span className="shrink-0 text-sm text-content-muted">{t(unitLabelKey(measurementUnit))}</span>
              </div>
            </div>
            <button type="button" aria-label={t('measurements.figure_next')} onClick={() => inputs.move(barField.key, 1)}
              className="flex size-12 shrink-0 items-center justify-center rounded-[8px] border border-border text-content"><ChevronLeft size={20} aria-hidden="true" /></button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={box} className="w-full space-y-3" data-measurement-view="figure">
      {figure}
      {extra.length > 0 && (
        <section aria-label={t('measurements.figure_extra')} className="space-y-2">
          <h3 className="text-base font-semibold text-content">{t('measurements.figure_extra')}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{extra.map((f) => card(f))}</div>
        </section>
      )}
    </div>
  );
}
