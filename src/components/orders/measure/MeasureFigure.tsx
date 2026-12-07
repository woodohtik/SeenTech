import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid } from 'lucide-react';
import { cn } from '../../../lib/utils';
import type { ElementSize } from '../../../lib/useElementSize';
import { fieldLabel, type TemplateField } from '../../../constants/measurementTemplate';
import type { MeasurementUnit } from '../../../utils/measurementUnits';
import type { useMeasurementInputs } from '../../measurements/useMeasurementInputs';
import ThobeFigureArt from '../../measurements/ThobeFigureArt';
import ThobeFigureBoard from '../../measurements/ThobeFigureBoard';
import FigureDims from '../../measurements/FigureDims';
import DressArt, { DRESS_AT } from '../../measurements/DressArt';
import { thobeFieldAt, thobeFieldGeometry } from '../../measurements/figureGeometry';
import { ZoneMarks, ZoneShapes, type FigureStyleZones } from '../../measurements/ThobeStyleZones';
import { CalloutLeads, chosenStyleGroups, StyleCalloutStage, StylePrefsStrip } from '../../measurements/StyleCallouts';
import { StyleArtCaption } from '../../measurements/StyleFigurePicker';
import { boardFit, calloutSides, STRIP_ROW, thobeFit } from './measureLayout';

/** Whether a measurement has a place on the thobe: in the «رسومي» view it is typed there. */
export const onThobe = (f: TemplateField) => !!thobeFieldAt(f);

/**
 * seen-quick-start-and-no-scroll-order-task.md, phase 4: the piece page's
 * drawing, as tall as the room it is given (`box`: the size of `stageRef`'s
 * element, which the page measures -- the room for the drawing and the line
 * under it, so what is drawn never changes the room it is drawn in).
 *
 *   * The thobe, drawn as chosen: its parts to press, each opening its window,
 *     and what is chosen around it -- cards on both sides with their arrows
 *     when there is room, one line under it when not (as before, StyleCallouts).
 *     The measurement being typed shows its measuring line.
 *   * `board` (the shop's «رسومي» view, where its thobe fits): each measurement
 *     written on its part (ThobeFigureBoard), typed straight in.
 *   * The dress: its numbers, the one being typed lit; pressing one goes to it.
 */
export function MeasureFigure({
  stageRef, box, kind, zones, values, inputs, measurementUnit, board, missing, showNotes = true, strip, onAll, onPickField,
}: {
  stageRef: React.Ref<HTMLDivElement>;
  box: ElementSize;
  kind: 'thobe' | 'dress';
  /** The thobe's parts to press (men's tailoring). */
  zones?: FigureStyleZones;
  /** The piece's choices: the thobe is drawn with them. */
  values: object;
  /** The measurements (not for a staff member who may not see them). */
  inputs?: ReturnType<typeof useMeasurementInputs>;
  measurementUnit: MeasurementUnit;
  /** The «رسومي» view's thobe, when it fits (measureLayout.boardFit). */
  board: ReturnType<typeof boardFit>;
  /** The required measurements left empty, after «موافق» refused. */
  missing?: ReadonlySet<string>;
  showNotes?: boolean;
  /** Under the thobe when the cards have no room beside it: 'all' adds «الكل» (a phone, where the panel is another tab). */
  strip: 'line' | 'all';
  onAll: () => void;
  onPickField?: (key: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const chosen = zones ? chosenStyleGroups(zones) : [];
  const sides = calloutSides(chosen);
  const active = inputs?.active ?? null;
  const activeField = active && inputs ? inputs.fieldOf[active] : null;

  let stage: React.ReactNode = null;
  let beside = false;
  if (kind === 'dress') {
    const side = Math.floor(Math.min(box.w, box.h));
    const shown = inputs?.entered.filter((f) => f.kind === 'builtin' && DRESS_AT[f.key]) ?? [];
    stage = side > 0 && (
      <svg viewBox="-5 -5 110 110" width={side} height={side} className="text-content-muted" role="img" aria-label={t('measurements.womens_figure')} data-measure-dress="">
        <DressArt />
        {shown.map((f) => {
          const at = DRESS_AT[f.key];
          const on = active === f.key;
          return (
            <g key={f.key} data-dress-mark={f.key} onClick={onPickField ? () => onPickField(f.key) : undefined} style={{ cursor: onPickField ? 'pointer' : undefined }}>
              <circle cx={at.x} cy={at.y} r={on ? 4.2 : 3.4} fill={on ? 'var(--brand, #1F6FEB)' : '#fff'} stroke={on ? 'none' : 'currentColor'} strokeWidth="0.5" />
              <text x={at.x} y={at.y + 1.3} textAnchor="middle" fontSize="3.6" fontWeight="700" fill={on ? '#fff' : '#1b1f24'}>{f.slot}</text>
            </g>
          );
        })}
      </svg>
    );
  } else if (board && inputs) {
    beside = board.beside && !!zones;
    const label = (f: TemplateField) => fieldLabel(f, t, i18n.language);
    const thobe = (
      <ThobeFigureBoard
        width={board.width}
        idPrefix="mline"
        styleZones={zones && beside ? { ...zones, leads: chosen } : zones}
        activeKey={active}
        onPick={(key) => { inputs.setActive(key); inputs.inputs.current[key]?.focus(); }}
        fields={inputs.entered.filter(onThobe).map((f) => ({
          field: f, label: label(f), value: inputs.display(f.key), filled: inputs.valueOf(f.key) > 0,
          hasNote: showNotes && inputs.noteOf(f.key) !== '', missing: !!missing?.has(f.key),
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
    stage = zones && beside ? <StyleCalloutStage zones={zones} figureWidth={board.width}>{thobe}</StyleCalloutStage> : thobe;
  } else {
    // Where the panel is another tab, «الكل» is under the thobe whatever is chosen: its line is always there.
    const fit = zones && strip === 'all'
      ? thobeFit({ w: box.w, h: Math.max(0, box.h - STRIP_ROW) }, sides)
      : thobeFit(box, sides, !!zones);
    beside = fit.beside && !!zones;
    const width = fit.width;
    const geometry = activeField ? thobeFieldGeometry(activeField) : null;
    const thobe = width > 0 && (
      <div className="relative" dir="ltr" style={{ width, height: (width * 1000) / 880 }} data-measure-thobe="">
        <ThobeFigureArt className="absolute inset-0 h-full w-full" styleValues={zones?.values ?? values}>
          {beside && <CalloutLeads groups={chosen} scale={width / 880} />}
          {zones && <ZoneShapes parts={zones.parts} active={zones.active} onPick={zones.onPick} />}
          {activeField && geometry && inputs && (
            <FigureDims activeKey={activeField.key} showLeads={false}
              items={[{ key: activeField.key, geometry, filled: inputs.valueOf(activeField.key) > 0 }]} />
          )}
        </ThobeFigureArt>
        {zones && <ZoneMarks {...zones} width={width} />}
      </div>
    );
    stage = zones && beside && thobe ? <StyleCalloutStage zones={zones} figureWidth={width} gutter={fit.gutter}>{thobe}</StyleCalloutStage> : thobe;
  }

  return (
    <>
      {zones && !board && <p className="m-0 shrink-0 text-center text-sm font-bold text-brand">{t('measurements.style_tap.hint')}</p>}
      {/* The stage is measured, and what it holds is laid over it: the drawing follows the room, never the other way. */}
      <div ref={stageRef} className="relative min-h-0 flex-1" data-measure-stage="" data-measure-board={board && kind === 'thobe' ? '' : undefined}>
        <div className="absolute inset-0 flex flex-col gap-1.5">
          <div className="flex min-h-0 flex-1 items-center justify-center">{stage}</div>
      {zones && !board && (!beside || strip === 'all') && (
        <div className="flex h-11 shrink-0 items-center gap-2 overflow-hidden" data-measure-strip={beside ? undefined : ''}>
          {!beside && <StylePrefsStrip zones={zones} hint={false} expandable={false} className="min-w-0 flex-1" />}
          {strip === 'all' && (
            <button type="button" onClick={onAll} aria-haspopup="dialog" aria-label={t('measurements.style_tap.show_all')}
              className={cn('ms-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand')}>
              <LayoutGrid size={18} aria-hidden="true" />
              {t('measurements.style_tap.all')}
            </button>
          )}
        </div>
      )}
        </div>
      </div>
      {zones && !board && <div className="shrink-0"><StyleArtCaption values={values} /></div>}
    </>
  );
}

export default MeasureFigure;
