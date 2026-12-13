import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { fieldLabel, type TemplateField } from '../../../constants/measurementTemplate';
import type { useMeasurementInputs } from '../useMeasurementInputs';
import ThobeFigureArt from '../ThobeFigureArt';
import DressArt from '../DressArt';
import FigureDims from '../FigureDims';
import { thobeFieldGeometry } from '../figureGeometry';
import { STYLE_ZONES, type StylePartKey } from '../figureStyleZones';
import { ZoneMarks, ZoneShapes, type FigureStyleZones } from '../ThobeStyleZones';
import type { CalloutEntry } from '../StyleCallouts';
import { FIT, pagesOf, pageSizes, placeChips, type ChipPlace, type PrefCard, type PrefPoint, type Pt, type Rect } from './compactFit';
import { aroundPlan } from './aroundFit';
import { columnsPlan } from './columnsFit';
import { PartButtons, PrefArrows, PrefCards } from './PrefCards';
import { DRAWN, drawnAt } from './CompactDrawing';
import { fitId, fitInputProps } from './CompactLine';
import { guardField, useGuard } from '../guard/MeasureGuard';
import { TriangleAlert } from 'lucide-react';
import { NoteButton } from './CompactNote';

/** A measurement's box while it is typed in: its whole name, the field at its full height, the note's icon. */
const OPEN = { w: 168, h: 82 };

export interface FigurePlan {
  /** The measurements on the drawing at a time. */
  size: number;
  /** The scissors marks are drawn (they give way before the measurements are shown in two goes). */
  marks: boolean;
  /** Each page's boxes. */
  pages: ChipPlace[][];
  /** The drawing's box in the stage, and its scale. */
  art: Rect;
  scale: number;
  markAt: Partial<Record<StylePartKey, { x: number; y: number }>>;
  /** The piece's chosen preferences around this same thobe («رسومي» on a computer): their cards, each with its arrow. */
  around?: { card: number; cards: PrefCard[]; hidden: number; more: Pt | null };
}

/**
 * «رسومي» in a stage `width` x `height`: the drawing as tall as the stage, a
 * 96x48 box on each measurement's part. Counted, not hoped for
 * (compactFit.placeChips): no box on another nor on a scissors mark, none
 * outside the stage. When they do not all fit, the marks give way first (the
 * parts still open when pressed, and the piece's own thobe is beside the
 * measurements), then the measurements are shown nine at a time, then fewer.
 *
 * With `chosen` (a computer, the update of 8 December): the piece's chosen
 * preferences are cards on both sides of this thobe, and the boxes keep clear
 * of their dots and arrows (aroundFit.aroundPlan); no scissors marks then --
 * pressing a part of the thobe opens its preferences.
 */
export function figurePlan(fields: readonly TemplateField[], dress: boolean, width: number, height: number, parts: readonly StylePartKey[], chosen?: readonly PrefPoint[] | null): FigurePlan | null {
  if (width <= 0 || height <= 0) return null;
  const view = dress ? DRAWN.womens : DRAWN.thobe;
  // A computer: the measurements in two columns beside the garment, the preferences outside them (ت3).
  const columns = columnsPlan(width, height, view, fields.map((f) => ({ key: f.key, at: drawnAt(f, dress) })), chosen && !dress ? chosen : null);
  if (columns) {
    const px = (p: { x: number; y: number }) => ({ x: columns.art.x + (p.x - view.x) * columns.scale, y: columns.art.y + (p.y - view.y) * columns.scale });
    const markAt = chosen ? {} : Object.fromEntries(STYLE_ZONES.filter((z) => parts.includes(z.part)).map((z) => [z.part, px(z.mark)])) as FigurePlan['markAt'];
    return { size: columns.size, marks: !chosen, pages: columns.pages, art: columns.art, scale: columns.scale, markAt, around: columns.around };
  }
  if (chosen && !dress) {
    const around = aroundPlan(width, height, view, fields.map((f) => ({ key: f.key, at: drawnAt(f, false) })), chosen);
    if (around) return { size: around.size, marks: false, pages: around.pages, art: around.art, scale: around.scale, markAt: {}, around: { card: around.card, cards: around.cards, hidden: around.hidden, more: around.more } };
  }
  const scale = Math.min(height / view.h, width / view.w);
  const art = { x: (width - view.w * scale) / 2, y: (height - view.h * scale) / 2, w: view.w * scale, h: view.h * scale };
  const px = (p: { x: number; y: number }) => ({ x: art.x + (p.x - view.x) * scale, y: art.y + (p.y - view.y) * scale });
  // A mark stays whole inside the stage (the neck's is at the drawing's top edge).
  const inside = (p: { x: number; y: number }) => ({ x: Math.min(Math.max(p.x, 24), Math.max(24, width - 24)), y: Math.min(Math.max(p.y, 26), Math.max(26, height - 24)) });
  const markAt = Object.fromEntries(STYLE_ZONES.filter((z) => parts.includes(z.part)).map((z) => [z.part, inside(px(z.mark))])) as FigurePlan['markAt'];
  // A mark is 48px where a finger presses it.
  const markRects = Object.values(markAt).map((m) => ({ x: m!.x - 24, y: m!.y - 24, w: 48, h: 48 }));
  const items = fields.map((f) => { const at = drawnAt(f, dress); return { key: f.key, at: at ? px(at) : null }; });
  for (const size of pageSizes(items.length)) {
    for (const marks of markRects.length ? [true, false] : [false]) {
      const pages = pagesOf(items, size).map((page) => placeChips(page, width, height, marks ? markRects : []));
      if (pages.every((p) => p)) return { size, marks, pages: pages as ChipPlace[][], art, scale, markAt };
    }
  }
  return null;
}

/** The drawing of «رسومي» with a page of its measurements' boxes on it. */
export function CompactFigure({ dress, plan, page, width, height, inputs, invalid, zones, onNote, entries, onAll }: {
  dress: boolean;
  plan: FigurePlan;
  page: number;
  width: number;
  height: number;
  inputs: ReturnType<typeof useMeasurementInputs>;
  invalid?: ReadonlySet<string>;
  zones?: FigureStyleZones;
  onNote: (key: string, anchor: HTMLElement) => void;
  /** The chosen preferences' names, for the cards of `plan.around`, and what «+العدد تفضيلات» opens. */
  entries?: readonly CalloutEntry[];
  onAll?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const guard = useGuard();
  // The box being typed in is open at its full size, in its place; it closes when the focus leaves it.
  const [open, setOpen] = useState<string | null>(null);
  const chips = useMemo(() => plan.pages[Math.min(page, plan.pages.length - 1)] ?? [], [plan, page]);
  const view = dress ? DRAWN.womens : DRAWN.thobe;
  const viewBox = `${view.x} ${view.y} ${view.w} ${view.h}`;
  const { art } = plan;
  const shown = useMemo(() => new Set(chips.map((c) => c.key)), [chips]);
  const dims = dress ? [] : chips.flatMap((c) => {
    const f = inputs.fieldOf[c.key];
    const g = f && thobeFieldGeometry(f);
    return g ? [{ key: c.key, geometry: g, filled: inputs.valueOf(c.key) > 0 }] : [];
  });

  return (
    <div dir="ltr" data-fit-figure="" className="relative h-full w-full">
      {dress ? (
        <svg viewBox={viewBox} className="absolute text-content-muted" style={{ left: art.x, top: art.y, width: art.w, height: art.h }} aria-hidden="true"><DressArt /></svg>
      ) : (
        <ThobeFigureArt viewBox={viewBox} className="absolute" style={{ left: art.x, top: art.y, width: art.w, height: art.h }} dimmed={!!inputs.active} styleValues={zones?.values}>
          {zones && <ZoneShapes parts={zones.parts} active={zones.active} onPick={zones.onPick} />}
          <FigureDims items={dims} activeKey={inputs.active && shown.has(inputs.active) ? inputs.active : null} showLeads={false} onPick={(key) => inputs.inputs.current[key]?.focus()} />
        </ThobeFigureArt>
      )}
      {/* A measurement's point is a hollow grey ring, and a box moved off it keeps a thin dashed grey line back to it: never taken for a preference's arrow. */}
      <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden="true">
        {chips.map((c) => {
          if (!c.at) return null;
          const nx = Math.max(c.x, Math.min(c.at.x, c.x + FIT.chipW));
          const ny = Math.max(c.y, Math.min(c.at.y, c.y + FIT.chipH));
          const far = Math.hypot(c.at.x - nx, c.at.y - ny) > 4;
          return (
            <g key={c.key}>
              {far && <line data-chip-lead={c.key} x1={c.at.x} y1={c.at.y} x2={nx} y2={ny} stroke="var(--seen-neutral-500, #82888F)" strokeWidth={1.4} strokeDasharray="4 3" />}
              {far && <circle data-chip-point={c.key} cx={c.at.x} cy={c.at.y} r={4} fill="var(--surface, #fff)" stroke="var(--seen-neutral-500, #82888F)" strokeWidth={2} />}
            </g>
          );
        })}
      </svg>
      {plan.around && <PrefArrows cards={plan.around.cards} width={width} height={height} />}
      {chips.map((c) => {
        const f = inputs.fieldOf[c.key];
        if (!f) return null;
        const label = fieldLabel(f, t, i18n.language);
        const bad = !!invalid?.has(c.key);
        const note = inputs.noteOf(c.key);
        const isOpen = open === c.key;
        const g = guardField(guard, c.key, bad, i18n.dir() === 'rtl');
        const box = isOpen
          ? {
            left: Math.max(1, Math.min(c.x + FIT.chipW / 2 - OPEN.w / 2, width - OPEN.w - 1)),
            top: Math.max(1, Math.min(c.y + FIT.chipH / 2 - OPEN.h / 2, height - OPEN.h - 1)),
            width: OPEN.w, height: OPEN.h,
          }
          : { left: c.x, top: c.y, width: FIT.chipW, height: FIT.chipH };
        return (
          <div key={c.key} data-figure-chip="" data-fit-item={isOpen ? undefined : ''} data-field={c.key} data-open={isOpen ? '' : undefined} dir={i18n.dir()} title={isOpen ? undefined : note ? `${label}: ${note}` : label}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen((o) => (o === c.key ? null : o)); }}
            className={cn('absolute flex flex-col justify-center rounded-[10px] border bg-surface shadow-sm',
              isOpen ? 'z-20 gap-1 border-brand px-2 shadow-[var(--seen-shadow-float)]' : 'px-1.5', !isOpen && (bad ? 'border-danger' : g.warned ? 'border-warning bg-[var(--seen-warning-bg)]' : 'border-[#B9D9E7] hover:border-brand'))}
            style={box}>
            <label htmlFor={fitId(c.key)} data-fit-small={isOpen ? undefined : ''}
              className={cn('flex min-w-0 items-center gap-1 font-semibold text-content', isOpen ? 'text-sm leading-tight' : 'text-xs leading-4')}>
              {/* seen-measure-guard-task.md: a closed box with a warning shows ⚠ in its number's place (no room added). */}
              {g.warned && !isOpen
                ? <TriangleAlert aria-hidden="true" data-guard-chip={c.key} size={16} className="shrink-0 text-warning" />
                : <span aria-hidden="true" data-fit-small="" className="grid size-4 shrink-0 place-items-center rounded-full bg-[#EBEDEF] text-xs font-bold tabular-nums">{f.slot}</span>}
              <span className={isOpen ? 'min-w-0 [overflow-wrap:anywhere]' : 'min-w-0 truncate'}>{label}</span>
              {f.required && <span aria-hidden="true" className="text-danger">*</span>}
            </label>
            <div className="relative flex min-w-0 items-center gap-1">
              <input {...fitInputProps(inputs, f, bad, g)}
                onFocus={(e) => { inputs.setActive(c.key); setOpen(c.key); g.onFocus(e.currentTarget.closest<HTMLElement>('[data-figure-chip]') ?? e.currentTarget); }}
                className={cn('min-w-0 flex-1 bg-transparent p-0 text-center font-heading font-extrabold text-content tabular-nums outline-none placeholder:text-content-muted/50',
                  isOpen ? 'h-11 rounded-[10px] border border-[var(--seen-neutral-500)] text-lg focus:border-brand' : 'h-6 min-h-0 border-0 text-base', isOpen && g.inputClass)} />
              {isOpen ? g.mark : g.why}
              {isOpen && <NoteButton name={label} note={note} onOpen={(el) => onNote(c.key, el)} />}
            </div>
            {!isOpen && note && <span aria-hidden="true" className="absolute end-1 top-1 size-[7px] rounded-full bg-brand" />}
          </div>
        );
      })}
      {zones && plan.marks && <ZoneMarks {...zones} width={art.w} positions={plan.markAt} />}
      {zones && plan.around && (
        <>
          <PartButtons zones={zones} />
          <PrefCards cards={plan.around.cards} width={plan.around.card} entries={entries ?? []} zones={zones} hidden={plan.around.hidden} more={plan.around.more} onAll={onAll ?? (() => undefined)} />
        </>
      )}
    </div>
  );
}
