import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { useElementSize, type ElementSize } from '../../../lib/useElementSize';
import type { Measurements } from '../../../types';
import { fieldLabel, type TemplateField, type TemplateView } from '../../../constants/measurementTemplate';
import { unitLabelKey, type MeasurementUnit } from '../../../utils/measurementUnits';
import { useMeasurementInputs } from '../useMeasurementInputs';
import { GuardStatus, useGuard } from '../guard/MeasureGuard';
import type { FigureStyleZones } from '../ThobeStyleZones';
import { usePrefButtons } from '../StyleCallouts';
import { STYLE_ANCHORS, type StylePartKey } from '../figureStyleZones';
import { FIT, drawingPlans, gridPlans, gridRow, pageSizes, pagesOf, type DrawingPlan, type GridPlan } from './compactFit';
import { useFittingPlan } from './useFittingPlan';
import { CompactLine } from './CompactLine';
import { CompactDrawing, drawnRatio } from './CompactDrawing';
import { CompactFigure, figurePlan } from './CompactFigure';
import { NotePopover } from './CompactNote';
import { FigureTools } from './FigureTools';

const NO_PARTS: readonly StylePartKey[] = [];

type Arrangement = { size: number; grid?: GridPlan; drawing?: DrawingPlan };

/** The measurements of the template's first side (the right one in Arabic); the rest are its second. */
const startOf = (list: readonly TemplateField[]) => list.filter((f) => f.column === 'start');
const gridStyle = (cols: number): React.CSSProperties => ({ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: FIT.gap });

/**
 * A piece's measurements in a box that never scrolls
 * (seen-piece-measure-fit-screen-task.md, phase 2): the shop's three views of
 * the same values, each taking the arrangement its room allows.
 *
 *   «بيانات»        the measurements in as many columns as the width holds;
 *   «بيانات ورسم»   the drawing as tall as the room between the template's
 *                   two sides, or above the measurements when it is narrow;
 *   «رسومي»         the drawing as tall as the room, a small box on each part.
 *
 * The same typing, rounding, notes and Enter as the customer's page
 * (useMeasurementInputs), and the same values object: a switch of view loses
 * nothing. When a room cannot hold them all, they are shown nine at a time
 * (question 2): two buttons in the box's top line, the measurements changing
 * in place -- only then.
 *
 * `around` («رسومي» on a computer, phase 3-أ): the piece's preferences have
 * no box of their own beside this one. Their cards go around this thobe, an
 * arrow from each one's place on it, and their heading's buttons into this
 * box's top line (FigureTools).
 */
export function CompactMeasurements({ dress, template, view, values, onChange, measurementUnit, invalid, styleZones, around, box: fixed }: {
  dress: boolean;
  template: readonly TemplateField[];
  view: TemplateView;
  values: Measurements;
  onChange: (values: Measurements) => void;
  measurementUnit: MeasurementUnit;
  /** The required measurements left empty after a refused save: marked, and the first one shown. */
  invalid?: ReadonlySet<string>;
  /** The thobe's parts to press on a view with a drawing, and the piece's choices drawn on it. */
  styleZones?: FigureStyleZones;
  /** The preferences go around the «رسومي» thobe: what «عرض كل الخيارات» opens, and the fields of «إضافات وتطريز». */
  around?: { onAll: () => void; extras?: React.ReactNode; extrasFilled?: boolean };
  /** A given room instead of the stage's own (tests). */
  box?: ElementSize;
}) {
  const { t, i18n } = useTranslation();
  const inputs = useMeasurementInputs({ template, values, onChange, measurementUnit });
  const fields = inputs.entered;
  const stage = useRef<HTMLDivElement>(null);
  const room = useElementSize(stage, fixed, true);
  const w = Math.floor(room.w);
  const h = Math.floor(room.h);
  const zones = dress ? undefined : styleZones;
  const parts = zones?.parts;
  // Every preference offered, for the buttons around the «رسومي» thobe.
  const prefs = usePrefButtons(zones?.values, parts ?? NO_PARTS, zones?.styleRows, zones?.styleGroups);
  const circled = view === 'figure' && !!around && !!zones;
  const points = useMemo(() => (circled ? prefs.map((p) => ({ key: p.group as string, ...STYLE_ANCHORS[p.group], chosen: !!p.entry })) : null), [circled, prefs]);

  // The arrangements this room may take, best first; each is drawn and checked (a long name can make it taller than counted).
  const arrangements = useMemo<Arrangement[]>(() => {
    const all = { size: Math.max(1, fields.length), grid: { cols: 1, tall: false } };
    if (view === 'figure' || w <= 0 || h <= 0) return [all];
    const found = pageSizes(fields.length).flatMap((size): Arrangement[] => {
      if (view === 'data') return gridPlans(w, h, size).map((grid) => ({ size, grid }));
      const first = fields.slice(0, size);
      const start = startOf(first).length;
      return drawingPlans(w, h, start, first.length - start, drawnRatio(dress)).map((drawing) => ({ size, drawing }));
    });
    return found.length ? found : [{ size: 1, grid: { cols: 1, tall: true } }];
  }, [view, w, h, fields, dress]);
  const names = fields.map((f) => fieldLabel(f, t, i18n.language)).join('|');
  const { plan, look } = useFittingPlan(arrangements, `${view}|${w}x${h}|${names}`, stage, (a) => Math.ceil(fields.length / Math.max(1, a.size)));
  const arrangement = plan ?? arrangements[0];
  const figure = useMemo(() => (view === 'figure' ? figurePlan(fields, dress, w, h, parts ?? [], points) : null), [view, fields, dress, w, h, parts, points]);

  const size = view === 'figure' ? figure?.size ?? Math.max(1, fields.length) : arrangement.size;
  const pages = useMemo(() => pagesOf(fields, size), [fields, size]);
  const [turned, setPage] = useState(0);
  // While an arrangement is being looked at, each of its pages in turn (before the screen is painted); then the one turned to.
  const page = Math.min(view === 'figure' ? turned : look ?? turned, pages.length - 1);
  const shown = pages[page];

  // The page follows the field in use (Enter on a page's last field goes to the next page's first), and a refused save's first empty field.
  const pageOf = (key: string | null | undefined) => (key ? pages.findIndex((p) => p.some((f) => f.key === key)) : -1);
  const wanted = useRef<string | null>(null);
  const active = inputs.active;
  useEffect(() => {
    const at = pageOf(active);
    if (at >= 0 && at !== page) { wanted.current = active; setPage(at); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the field in use changes
  }, [active]);
  const firstMissing = invalid ? fields.find((f) => invalid.has(f.key))?.key : undefined;
  useEffect(() => {
    const at = pageOf(firstMissing);
    if (at >= 0 && at !== page) { wanted.current = firstMissing!; setPage(at); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the marked fields change
  }, [firstMissing, invalid]);
  // seen-measure-guard-task.md: «رجوع للتعديل» goes to the first unusual field, on its page.
  const backTo = useGuard()?.want;
  useEffect(() => {
    const at = pageOf(backTo);
    if (at >= 0 && at !== page) setPage(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a field is asked for
  }, [backTo]);
  useEffect(() => {
    const key = wanted.current;
    if (!key) return;
    const el = inputs.inputs.current[key];
    if (el) { el.focus(); el.select?.(); wanted.current = null; }
  });

  const [note, setNote] = useState<{ key: string; anchor: HTMLElement } | null>(null);
  const openNote = (key: string, anchor: HTMLElement) => setNote({ key, anchor });
  const closeNote = () => {
    if (!note) return;
    inputs.setNote(note.key, inputs.noteOf(note.key).trim());
    const back = note.anchor;
    setNote(null);
    requestAnimationFrame(() => { if (back.isConnected) back.focus(); else inputs.inputs.current[note.key]?.focus(); });
  };

  const line = (f: TemplateField, tall: boolean, roomy = false) => (
    <CompactLine key={f.key} field={f} inputs={inputs} measurementUnit={measurementUnit} tall={tall} roomy={roomy} invalid={!!invalid?.has(f.key)} onNote={openNote} />
  );
  const drawing = () => (
    <CompactDrawing dress={dress} fields={shown} active={inputs.active} zones={zones}
      onPick={(key) => { inputs.setActive(key); inputs.inputs.current[key]?.focus(); }} />
  );

  let body: React.ReactNode = null;
  if (view === 'figure') {
    body = figure && <CompactFigure dress={dress} plan={figure} page={page} width={w} height={h} inputs={inputs} invalid={invalid} zones={zones} onNote={openNote} prefs={prefs} onAll={around?.onAll} />;
  } else if (arrangement.drawing?.kind === 'beside') {
    const { tall, cols, figure: figureWidth } = arrangement.drawing;
    const side = (list: readonly TemplateField[]) => (
      <div className="grid min-w-0 content-center" style={gridStyle(cols)}>{list.map((f) => line(f, tall))}</div>
    );
    const start = startOf(shown);
    body = (
      <div data-fit-layout="beside" className="grid h-full min-h-0 items-stretch" style={{ gridTemplateColumns: `minmax(0, 1fr) ${figureWidth}px minmax(0, 1fr)`, gap: FIT.gap }}>
        {/* The fields keep the template's order (Tab and Enter); the drawing is placed between them. */}
        <div data-layout-column="" className="col-start-1 row-start-1 grid min-h-0 min-w-0">{side(start)}</div>
        <div data-layout-column="" className="col-start-3 row-start-1 grid min-h-0 min-w-0">{side(shown.filter((f) => !start.includes(f)))}</div>
        <div className="col-start-2 row-start-1 min-h-0 min-w-0">{drawing()}</div>
      </div>
    );
  } else if (arrangement.drawing?.kind === 'stack') {
    const { figure: figureHeight, grid } = arrangement.drawing;
    body = (
      <div data-fit-layout="stack" className="grid h-full min-h-0" style={{ gridTemplateRows: `${figureHeight}px minmax(0, 1fr)`, gap: FIT.gap }}>
        {drawing()}
        <div className="grid min-h-0 min-w-0 content-start" style={gridStyle(grid.cols)}>{shown.map((f) => line(f, grid.tall))}</div>
      </div>
    );
  } else {
    const grid = arrangement.grid ?? { cols: 1, tall: false };
    // ت4: the rows fill the box's height, spread over it, the fields bigger.
    const row = gridRow(h, shown.length, grid.cols, grid.tall);
    body = (
      <div data-fit-layout="grid" className={cn('grid', row ? 'h-full' : 'content-start')} style={{ ...gridStyle(grid.cols), ...(row ? { gridAutoRows: `${row}px`, alignContent: 'space-evenly' } : {}) }}>
        {shown.map((f) => line(f, grid.tall, !!row && row >= 72))}
      </div>
    );
  }

  const noted = note ? inputs.fieldOf[note.key] : null;
  return (
    <div data-measurement-view={view} data-fit-pages={pages.length} className="flex h-full min-h-0 min-w-0 flex-col gap-2">
      {/* With the preferences' buttons in it the line is as high as the pager's, so the stage keeps its height when the pager comes. */}
      <div data-fit-head="" className={cn('flex shrink-0 items-center gap-2', view === 'figure' && around ? 'min-h-11' : 'min-h-7')}>
        <p className="m-0 min-w-0 flex-1 truncate text-sm font-medium text-content-muted">{t('measurements.figure_unit', { unit: t(unitLabelKey(measurementUnit)) })}</p>
        <GuardStatus />
        {view === 'figure' && around && (
          <FigureTools count={zones ? prefs.filter((p) => p.entry).length : undefined} onAll={around.onAll} extras={around.extras} extrasFilled={around.extrasFilled} />
        )}
        {pages.length > 1 && (
          <div role="group" aria-label={t('orders.fit.tiers_label')} data-fit-pager="" className="flex shrink-0 rounded-[10px] bg-surface-muted p-0.5">
            {pages.map((p, i) => (
              <button key={p[0].key} type="button" aria-pressed={i === page} onClick={() => setPage(i)}
                className={cn('min-h-10 px-3 text-sm font-bold tabular-nums', i === page ? 'bg-surface text-content shadow-sm' : 'text-content-muted hover:text-content')}>
                {t('orders.fit.page_range', { from: p[0].slot, to: p[p.length - 1].slot })}
              </button>
            ))}
          </div>
        )}
      </div>
      <div ref={stage} data-fit-stage="" className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className="absolute inset-0">{body}</div>
      </div>
      {note && noted && (
        <NotePopover anchor={note.anchor} name={fieldLabel(noted, t, i18n.language)} value={inputs.noteOf(note.key)}
          onChange={(text) => inputs.setNote(note.key, text)} onClose={closeNote} />
      )}
    </div>
  );
}

export default CompactMeasurements;
