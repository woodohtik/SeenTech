import React, { useCallback, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid, Shirt } from 'lucide-react';
import VisualMeasurements from '../VisualMeasurements';
import ThobeFigureArt from './ThobeFigureArt';
import StylePartPanel from './StylePartPanel';
import { useStyleParts, ZoneMarks, ZoneShapes } from './ThobeStyleZones';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { styleEntries, type StyleGroupRow, type StyleOptionRow } from '../../constants/styleOptions';
import type { StylePartKey } from './figureStyleZones';

/**
 * The tailoring options from the thobe's shape (seen-thobe-tap-style-prefs-task.md,
 * phase 4): a small thobe (no measurement boxes) drawn as chosen, its five
 * parts to press, and the pressed part's options beside it (under it on a
 * narrow box). «عرض كل الخيارات» switches to the whole list as before, and
 * back. Saved in the same fields (onChange(key, value)).
 */
export default function StyleFigurePicker({ values, onChange, styleRows, styleGroups, saved, readOnly, width = 240, heading }: {
  values: object;
  onChange: (field: string, value: string) => void;
  styleRows?: readonly StyleOptionRow[];
  styleGroups?: readonly StyleGroupRow[];
  saved?: object | null;
  readOnly?: boolean;
  /** The drawing's width in px (200 to 260). */
  width?: number;
  heading?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const panelId = useId();
  const [active, setActive] = useState<StylePartKey | null>(null);
  const [all, setAll] = useState(false);
  const marks = useRef(new Map<StylePartKey, HTMLButtonElement | null>());
  const { parts, counts } = useStyleParts(values, { styleRows, styleGroups, saved });
  const pick = (part: StylePartKey) => setActive((cur) => (cur === part ? null : part));
  const close = useCallback(() => {
    setActive((cur) => {
      if (cur) requestAnimationFrame(() => marks.current.get(cur)?.focus());
      return null;
    });
  }, []);
  if (parts.length === 0) return null;
  const height = Math.round((width * 1000) / 880);

  const toggle = (
    <button type="button" onClick={() => { setAll((a) => !a); setActive(null); }} aria-pressed={all}
      className="min-h-11 inline-flex items-center gap-2 px-3 rounded-xl border border-border bg-surface text-sm font-bold text-content hover:border-brand">
      {all ? <Shirt size={18} aria-hidden="true" /> : <LayoutGrid size={18} aria-hidden="true" />}
      {all ? t('measurements.style_tap.show_figure') : t('measurements.style_tap.show_all')}
    </button>
  );

  return (
    <div className="@container space-y-4" data-style-figure-picker="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {heading ?? <p className="m-0 text-sm font-bold text-brand">{all ? null : t('measurements.style_tap.hint')}</p>}
        {toggle}
      </div>
      {all ? (
        <VisualMeasurements values={values} onChange={onChange} readOnly={readOnly} styleRows={styleRows} styleGroups={styleGroups} saved={saved} />
      ) : (
        <div className="grid grid-cols-1 @min-[36rem]:grid-cols-[auto_minmax(0,1fr)] gap-4 items-start">
          <div className="mx-auto">
            <div className="relative" dir="ltr" style={{ width, height }}>
              <ThobeFigureArt className="absolute inset-0 h-full w-full" styleValues={values}>
                {!readOnly && <ZoneShapes parts={parts} active={active} onPick={pick} />}
              </ThobeFigureArt>
              {!readOnly && (
                <ZoneMarks parts={parts} active={active} counts={counts} width={width} panelId={panelId} onPick={pick}
                  markRef={(p, el) => { marks.current.set(p, el); }} />
              )}
            </div>
            <StyleArtCaption values={values} styleRows={styleRows} styleGroups={styleGroups} />
          </div>
          {active ? (
            <StylePartPanel id={panelId} part={active} values={values} onChange={onChange} onClose={close}
              styleRows={styleRows} styleGroups={styleGroups} saved={saved} readOnly={readOnly} />
          ) : readOnly ? null : (
            <div id={panelId} className="rounded-2xl border-[1.5px] border-dashed border-border p-5 text-center text-sm font-semibold text-content-muted">
              <b className="block text-base text-content mb-1">{t('measurements.style_tap.empty_title')}</b>
              {t('measurements.style_tap.empty_body')}
            </div>
          )}
        </div>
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
