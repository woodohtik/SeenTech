import React, { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid, Shirt } from 'lucide-react';
import VisualMeasurements from '../VisualMeasurements';
import ThobeFigureArt from './ThobeFigureArt';
import StylePartDialog from './StylePartDialog';
import { useStyleParts, ZoneMarks, ZoneShapes, type FigureStyleZones } from './ThobeStyleZones';
import { CalloutLeads, chosenStyleGroups, StyleCalloutStage, StylePrefsStrip } from './StyleCallouts';
import { CALLOUT, calloutsFit } from './styleCalloutLayout';
import { useElementWidth } from './useElementWidth';
import { useStylePart } from './useStylePart';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { styleEntries, type StyleGroupRow, type StyleOptionRow } from '../../constants/styleOptions';

/**
 * The tailoring options from the thobe's shape (seen-thobe-tap-style-prefs-task.md):
 * a small thobe (no measurement boxes) drawn as chosen, its five parts to
 * press -- each opens its window (StylePartDialog) -- and what is chosen
 * around it: cards on both sides with arrows when its box has the room, one
 * line under it when not (StyleCallouts). «عرض كل الخيارات» switches to the
 * whole list as before, and back. Saved in the same fields (onChange(key, value)).
 */
export default function StyleFigurePicker({ values, onChange, styleRows, styleGroups, saved, readOnly, width = 240, heading, layoutWidth }: {
  values: object;
  onChange: (field: string, value: string) => void;
  styleRows?: readonly StyleOptionRow[];
  styleGroups?: readonly StyleGroupRow[];
  saved?: object | null;
  readOnly?: boolean;
  /** The drawing's width in px (200 to 260). */
  width?: number;
  heading?: React.ReactNode;
  /** A fixed width of its box instead of the element's own (tests). */
  layoutWidth?: number;
}) {
  const { t } = useTranslation();
  const panelId = useId();
  const box = useRef<HTMLDivElement>(null);
  const boxWidth = useElementWidth(box, layoutWidth);
  const [all, setAll] = useState(false);
  const { active, open, close, markRef } = useStylePart();
  const { parts, counts } = useStyleParts(values, { styleRows, styleGroups, saved });
  if (parts.length === 0) return null;
  const height = Math.round((width * 1000) / 880);
  const zones: FigureStyleZones = { parts, counts, values, active, panelId, onPick: open, markRef, styleRows, styleGroups };
  const chosen = readOnly ? [] : chosenStyleGroups(zones);
  const beside = chosen.length > 0 && calloutsFit(boxWidth, width, CALLOUT.gutterSmall);

  const figure = (
    <div className="relative" dir="ltr" style={{ width, height }}>
      <ThobeFigureArt className="absolute inset-0 h-full w-full" styleValues={values}>
        {beside && <CalloutLeads groups={chosen} scale={width / 880} />}
        {!readOnly && <ZoneShapes parts={parts} active={active} onPick={open} />}
      </ThobeFigureArt>
      {!readOnly && <ZoneMarks parts={parts} active={active} counts={counts} width={width} panelId={panelId} onPick={open} markRef={markRef} />}
    </div>
  );

  return (
    <div ref={box} className="space-y-4" data-style-figure-picker="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {heading ?? <p className="m-0 text-sm font-bold text-brand">{all || readOnly ? null : t('measurements.style_tap.hint')}</p>}
        <button type="button" onClick={() => setAll((a) => !a)} aria-pressed={all}
          className="min-h-11 inline-flex items-center gap-2 px-3 rounded-xl border border-border bg-surface text-sm font-bold text-content hover:border-brand">
          {all ? <Shirt size={18} aria-hidden="true" /> : <LayoutGrid size={18} aria-hidden="true" />}
          {all ? t('measurements.style_tap.show_figure') : t('measurements.style_tap.show_all')}
        </button>
      </div>
      {all ? (
        <VisualMeasurements values={values} onChange={onChange} readOnly={readOnly} styleRows={styleRows} styleGroups={styleGroups} saved={saved} />
      ) : (
        <div className="space-y-2">
          {beside ? <StyleCalloutStage zones={zones} figureWidth={width} gutter={CALLOUT.gutterSmall}>{figure}</StyleCalloutStage> : <div className="mx-auto w-fit">{figure}</div>}
          <StyleArtCaption values={values} styleRows={styleRows} styleGroups={styleGroups} />
          {!readOnly && !beside && <StylePrefsStrip zones={zones} hint={false} />}
        </div>
      )}
      {active && !readOnly && (
        <StylePartDialog id={panelId} part={active} values={values} onChange={onChange} onClose={close}
          styleRows={styleRows} styleGroups={styleGroups} saved={saved} />
      )}
    </div>
  );
}

/** The two groups the thobe does not show (question 8): named under it. */
export function StyleArtCaption({ values, styleRows, styleGroups }: { values: object; styleRows?: readonly StyleOptionRow[]; styleGroups?: readonly StyleGroupRow[] }) {
  const { t } = useTranslation();
  const { groups } = useStyleOptions(styleRows, styleGroups);
  const named = styleEntries(values, groups, t, ['collarPadding', 'cuttingType']);
  return (
    <p className="m-0 mt-1 min-h-6 text-center text-sm font-bold text-content-muted" aria-live="polite" data-style-caption="">
      {named.map((e, i) => (
        <React.Fragment key={e.group}>{i > 0 && ' · '}{e.groupLabel}: <b className="text-content">{e.label}</b></React.Fragment>
      ))}
    </p>
  );
}
