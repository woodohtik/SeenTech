import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Measurements } from '../../types';
import type { MeasurementSetKey, MeasurementZone } from '../../constants/measurementFields';
import { fieldLabel, type TemplateField } from '../../constants/measurementTemplate';
import { formatMeasurement, unitLabelKey, type MeasurementUnit } from '../../utils/measurementUnits';
import { useMeasurementInputs } from './useMeasurementInputs';
import MeasurementFieldCard from './MeasurementFieldCard';
import ThobeFigureArt from './ThobeFigureArt';
import DressArt, { DRESS_AT } from './DressArt';
import { thobeFieldAt } from './figurePositions';
import { spreadPoints, stackCards } from './figureLayout';

/**
 * The figure view (seen-measurement-templates-task.md, phase 4b): the drawing
 * is the screen, each field on the part it measures, like the paper the
 * tailor fills by hand. The same drawing as «بيانات ورسم» (not a second one).
 *
 *   * From 768px of its own width: the drawing in the middle, the cards on
 *     either side, each level with its part and a thin line to it; cards near
 *     the same part are pushed apart (figureLayout.stackCards), none on another.
 *   * Narrower: the drawing full width with a 48px number on each part, and
 *     one input bar under it (name, field, «السابق» and «التالي»).
 *   * A measurement with no place on the drawing (a shop's own, not tied to
 *     a part): under it, in «مقاسات إضافية».
 *   * Tab and Enter follow the template's order, never the drawing's.
 *   * Read only: the values on their places -- the printed sheet uses it.
 */
export interface MeasurementFigureFormProps {
  values: Measurements;
  onChange: (values: Measurements) => void;
  measurementUnit: MeasurementUnit;
  template: readonly TemplateField[];
  setKey?: MeasurementSetKey;
  readOnly?: boolean;
  showNotes?: boolean;
  showAdvanced?: boolean;
  onShowAdvancedChange?: (show: boolean) => void;
  rememberAdvanced?: boolean;
  rememberKey?: string;
  /** A fixed width instead of the element's own (the printed sheet, tests). */
  layoutWidth?: number;
}

const CARD_W = 208;
const CARD_H = 104;
const LINE_GAP = 28;
const WIDE_FROM = 768;

function useElementWidth(ref: React.RefObject<HTMLElement | null>, fixed?: number) {
  const [width, setWidth] = useState(fixed ?? 0);
  useLayoutEffect(() => {
    if (fixed !== undefined) { setWidth(fixed); return; }
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fixed]);
  return width;
}

export default function MeasurementFigureForm({
  values, onChange, measurementUnit, template, setKey = 'thobe', readOnly = false, showNotes = true,
  showAdvanced, onShowAdvancedChange, rememberAdvanced = true, rememberKey = 'seen.measurements.showAdvanced', layoutWidth,
}: MeasurementFigureFormProps) {
  const { t, i18n } = useTranslation();
  const inputs = useMeasurementInputs({
    template, values, onChange, measurementUnit, readOnly, showAdvanced, onShowAdvancedChange,
    rememberKey: rememberAdvanced ? rememberKey : null,
  });
  const box = useRef<HTMLDivElement>(null);
  const width = useElementWidth(box, layoutWidth);
  const wide = width >= WIDE_FROM;

  const dress = setKey === 'womens';
  const view = dress ? { w: 100, h: 100 } : { w: 400, h: 800 };
  const atOf = (f: TemplateField) => (dress ? (f.kind === 'builtin' ? DRESS_AT[f.key] ?? null : null) : thobeFieldAt(f));
  const onFigure = inputs.shown.filter((f) => atOf(f));
  const extra = inputs.shown.filter((f) => !atOf(f));
  const label = (f: TemplateField) => fieldLabel(f, t, i18n.language);
  const activeField = inputs.active ? inputs.fieldOf[inputs.active] : null;
  const activeZone = (activeField?.zone ?? null) as MeasurementZone | null;

  // On a phone the bar always holds one field: the active one, else the first.
  const barField = activeField && onFigure.includes(activeField) ? activeField : onFigure[0];
  const [focusBar, setFocusBar] = useState(false);
  useEffect(() => {
    if (!focusBar || !barField) return;
    inputs.inputs.current[barField.key]?.focus();
    setFocusBar(false);
  }, [focusBar, barField, inputs.inputs]);

  // The drawing's zones only light up here; the numbers and cards are the controls.
  const art = (dw: number) => (dress ? (
    <svg viewBox="0 0 100 100" width={dw} height={(dw * view.h) / view.w} className="text-content-muted" aria-hidden="true"><DressArt /></svg>
  ) : (
    <ThobeFigureArt
      className="h-full w-full"
      dim={!!activeZone}
      zoneProps={(zone) => ({ id: `figure-zone-${zone}`, 'aria-hidden': true, animate: { opacity: activeZone && activeZone !== zone ? 0.3 : 1 } })}
      isOn={(zone) => activeZone === zone}
      zoneFill={(zone) => (activeZone === zone ? '#0F6E9633' : 'transparent')}
      zoneStroke={(zone, idle = '#94a3b8') => (activeZone === zone ? '#0F6E96' : idle)}
      highlightColor="#0F6E96"
    />
  ));

  const card = (f: TemplateField, style?: React.CSSProperties, extraClass?: string) => (
    <MeasurementFieldCard
      key={f.key} field={f} inputs={inputs} measurementUnit={measurementUnit} idPrefix="mfig"
      readOnly={readOnly} showNotes={showNotes} noteMode="toggle" style={style} className={extraClass} onFigure={!!style}
    />
  );

  let figure: React.ReactNode = null;
  if (width > 0 && wide) {
    const dw = Math.max(240, Math.min(380, width - 2 * (CARD_W + LINE_GAP)));
    const dh = (dw * view.h) / view.w;
    const scale = dw / view.w;
    const sideOf = (f: TemplateField) => (atOf(f)!.x < view.w / 2 ? 'left' : 'right');
    const placedOn = (side: 'left' | 'right') =>
      stackCards(onFigure.filter((f) => sideOf(f) === side).map((f) => ({ key: f.key, target: atOf(f)!.y * scale })), CARD_H, 8);
    const left = placedOn('left');
    const right = placedOn('right');
    const topOf = new Map([...left, ...right].map((p) => [p.key, p.top]));
    const height = Math.max(dh, ...[...left, ...right].map((p) => p.top + CARD_H));
    const drawingX = CARD_W + LINE_GAP;
    const total = drawingX * 2 + dw;
    figure = (
      // Placed by the drawing's own left and right; each card reads in the page's direction.
      <div className="relative mx-auto" style={{ width: total, height }} dir="ltr" data-figure-layout="wide">
        <div className="absolute" style={{ left: drawingX, top: 0, width: dw, height: dh }}>{art(dw)}</div>
        <svg className="pointer-events-none absolute inset-0" width={total} height={height} aria-hidden="true">
          {onFigure.map((f) => {
            const at = atOf(f)!;
            const isLeft = sideOf(f) === 'left';
            const y = (topOf.get(f.key) ?? 0) + CARD_H / 2;
            return (
              <g key={f.key}>
                <line x1={isLeft ? CARD_W : drawingX + dw + LINE_GAP} y1={y} x2={drawingX + at.x * scale} y2={at.y * scale}
                  stroke={inputs.active === f.key ? '#0F6E96' : '#94a3b8'} strokeWidth={inputs.active === f.key ? 1.5 : 1} />
                <circle cx={drawingX + at.x * scale} cy={at.y * scale} r={3} fill={inputs.active === f.key ? '#0F6E96' : '#64748b'} />
              </g>
            );
          })}
        </svg>
        {/* The DOM keeps the template's order (Tab and Enter), whatever the side. */}
        {onFigure.map((f) => card(f, {
          position: 'absolute', left: sideOf(f) === 'left' ? 0 : drawingX + dw + LINE_GAP, top: topOf.get(f.key) ?? 0,
          width: CARD_W, height: CARD_H,
        }, 'overflow-visible'))}
      </div>
    );
  } else if (width > 0) {
    const dw = Math.min(width, 420);
    const dh = (dw * view.h) / view.w;
    const scale = dw / view.w;
    const points = spreadPoints(onFigure.map((f) => ({ key: f.key, x: atOf(f)!.x * scale, y: atOf(f)!.y * scale })), 44);
    figure = (
      <div className="space-y-3" data-figure-layout="phone">
        <div className="relative mx-auto" style={{ width: dw, height: dh }} dir="ltr">
          {art(dw)}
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
                className="absolute flex size-12 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center"
                style={{ left: p.x, top: p.y }}
              >
                <span aria-hidden="true" className={cn('flex size-7 items-center justify-center rounded-full border text-sm font-bold tabular-nums',
                  on ? 'border-brand bg-brand text-white' : value > 0 ? 'border-brand bg-[#DAF1FF] text-brand' : 'border-[#0E2A42] bg-white text-[#0E2A42]')}>{f.slot}</span>
                {value > 0 && <span className="rounded bg-surface/90 px-1 text-sm font-bold text-brand tabular-nums">{formatMeasurement(value, measurementUnit)}</span>}
              </button>
            );
          })}
        </div>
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
                <input
                  id={`mfig-${barField.key}`}
                  ref={(el) => { inputs.inputs.current[barField.key] = el; }}
                  type="text" inputMode="decimal" enterKeyHint="next" dir="ltr" autoComplete="off"
                  aria-required={barField.required || undefined}
                  value={inputs.display(barField.key)}
                  placeholder="—"
                  onFocus={() => inputs.setActive(barField.key)}
                  onChange={(e) => inputs.type(barField.key, e.target.value)}
                  onBlur={() => inputs.leave(barField.key)}
                  onKeyDown={inputs.onKeyDown(barField.key)}
                  className="h-12 min-w-0 flex-1 rounded-[8px] border border-[var(--seen-neutral-500)] bg-surface px-3 text-center text-lg font-bold tabular-nums outline-none focus:border-brand"
                />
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
      {inputs.advancedKeys.length > 0 && !readOnly && (
        <div className="flex justify-center">
          <button
            type="button"
            aria-expanded={inputs.advancedOpen}
            onClick={() => inputs.setAdvancedOpen(!inputs.advancedOpen)}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] border border-[var(--seen-neutral-500)] bg-surface px-4 text-base font-semibold text-content hover:bg-surface-muted"
          >
            <span>{inputs.advancedOpen ? t('measurements.advanced_hide') : t('measurements.advanced_show')}</span>
            <span className="rounded-full bg-surface-muted px-2 text-sm font-medium leading-6 text-content-muted tabular-nums">
              {inputs.advancedFilled > 0 ? t('measurements.advanced_filled', { count: inputs.advancedFilled }) : inputs.advancedKeys.length}
            </span>
            <ChevronDown size={18} aria-hidden="true" className={cn('shrink-0 transition-transform motion-reduce:transition-none', inputs.advancedOpen && 'rotate-180')} />
          </button>
        </div>
      )}
    </div>
  );
}
