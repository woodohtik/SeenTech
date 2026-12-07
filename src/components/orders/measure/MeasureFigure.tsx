import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid } from 'lucide-react';
import { useElementSize, type ElementSize } from '../../../lib/useElementSize';
import ThobeFigureArt from '../../measurements/ThobeFigureArt';
import { ZoneMarks, ZoneShapes, type FigureStyleZones } from '../../measurements/ThobeStyleZones';
import { CalloutLeads, chosenStyleGroups, StyleCalloutStage, StylePrefsStrip } from '../../measurements/StyleCallouts';
import { StyleArtCaption } from '../../measurements/StyleFigurePicker';
import { calloutSides, STRIP_ROW, thobeFit } from './measureLayout';

/**
 * The piece's own small thobe for its preferences, where the measurements'
 * view has no drawing to press (the shop's «بيانات» view, a staff member who
 * may not see the measurements) and in the phone's «التفضيلات» tab
 * (seen-piece-measure-views-restore-task.md, phase 1 item 3). The
 * measurements themselves are the shop's views (MeasurementSelector): none
 * is typed here.
 *
 * As tall as the room it is given -- it measures its own stage, and what is
 * drawn is laid over the stage, so the drawing follows the room and never the
 * other way. Drawn as chosen, its parts to press (each opens its window), and
 * what is chosen around it: cards on both sides with their arrows when there
 * is room, one line under it when not (StyleCallouts).
 */
export function MeasureFigure({ zones, strip, onAll, box: fixed }: {
  /** The thobe's parts to press, and the piece's choices: the thobe is drawn with them. */
  zones: FigureStyleZones;
  /** Under the thobe when the cards have no room beside it: 'all' adds «الكل» (a phone, where the parts' buttons are under it). */
  strip: 'line' | 'all';
  onAll: () => void;
  /** A given room instead of the stage's own (tests). */
  box?: ElementSize;
}) {
  const { t } = useTranslation();
  const stage = useRef<HTMLDivElement>(null);
  const box = useElementSize(stage, fixed, true);
  const chosen = chosenStyleGroups(zones);
  const sides = calloutSides(chosen);
  // With «الكل» under the thobe its line is always there, whatever is chosen.
  const fit = strip === 'all' ? thobeFit({ w: box.w, h: Math.max(0, box.h - STRIP_ROW) }, sides) : thobeFit(box, sides, true);
  const { width, beside } = fit;
  const thobe = width > 0 && (
    <div className="relative" dir="ltr" style={{ width, height: (width * 1000) / 880 }} data-measure-thobe="">
      <ThobeFigureArt className="absolute inset-0 h-full w-full" styleValues={zones.values}>
        {beside && <CalloutLeads groups={chosen} scale={width / 880} />}
        <ZoneShapes parts={zones.parts} active={zones.active} onPick={zones.onPick} />
      </ThobeFigureArt>
      <ZoneMarks {...zones} width={width} />
    </div>
  );
  return (
    <>
      <p className="m-0 shrink-0 text-center text-sm font-bold text-brand">{t('measurements.style_tap.hint')}</p>
      <div ref={stage} className="relative min-h-0 flex-1" data-measure-stage="">
        <div className="absolute inset-0 flex flex-col gap-1.5">
          <div className="flex min-h-0 flex-1 items-center justify-center">
            {beside && thobe ? <StyleCalloutStage zones={zones} figureWidth={width} gutter={fit.gutter}>{thobe}</StyleCalloutStage> : thobe}
          </div>
          {(!beside || strip === 'all') && (
            <div className="flex h-11 shrink-0 items-center gap-2 overflow-hidden" data-measure-strip={beside ? undefined : ''}>
              {!beside && <StylePrefsStrip zones={zones} hint={false} expandable={false} className="min-w-0 flex-1" />}
              {strip === 'all' && (
                <button type="button" onClick={onAll} aria-haspopup="dialog" aria-label={t('measurements.style_tap.show_all')}
                  className="ms-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand">
                  <LayoutGrid size={18} aria-hidden="true" />
                  {t('measurements.style_tap.all')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="shrink-0"><StyleArtCaption values={zones.values} /></div>
    </>
  );
}

export default MeasureFigure;
