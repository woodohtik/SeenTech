import React, { useRef } from 'react';
import { useElementSize } from '../../../lib/useElementSize';
import type { TemplateField } from '../../../constants/measurementTemplate';
import ThobeFigureArt from '../ThobeFigureArt';
import DressArt, { DRESS_AT } from '../DressArt';
import FigureDims from '../FigureDims';
import { thobeFieldAt, thobeFieldGeometry, type Pt } from '../figureGeometry';
import { ZoneShapes, type FigureStyleZones } from '../ThobeStyleZones';

/** The part of each drawing's canvas a piece's page shows: the thobe without its empty top and bottom, the dress whole. */
export const DRAWN = {
  thobe: { x: 0, y: 30, w: 880, h: 940 },
  womens: { x: 0, y: 0, w: 100, h: 100 },
} as const;
export const drawnRatio = (dress: boolean): number => (dress ? 1 : DRAWN.thobe.w / DRAWN.thobe.h);

/** Where a measurement sits on its drawing's canvas; null for one with no place there (a shop's own). */
export function drawnAt(field: TemplateField, dress: boolean): { x: number; y: number } | null {
  if (dress) return field.kind === 'builtin' ? DRESS_AT[field.key] ?? null : null;
  return thobeFieldAt(field);
}

/** Where a measurement's number goes on the «بيانات ورسم» thobe: the middle of its measuring line, or the part it is taken at. */
function numberAt(field: TemplateField, dress: boolean): Pt | null {
  if (dress) return drawnAt(field, true);
  const g = thobeFieldGeometry(field);
  if (!g) return null;
  if (g.line) return { x: (g.line[0].x + g.line[1].x) / 2, y: (g.line[0].y + g.line[1].y) / 2 };
  return g.point ?? g.lead?.[0] ?? g.at;
}

/**
 * The drawing of «بيانات ورسم» on a piece's page: as large as the room it is
 * given and never larger (it measures its own box), each shown measurement's
 * measuring line and its number on it -- lit while its field is in use, and
 * pressing it goes to the field. A drawing too small for the numbers to be
 * read keeps the lines alone. The thobe is drawn as the piece's preferences say, and its parts
 * open their windows when pressed, as on the customer's page.
 */
export function CompactDrawing({ dress, fields, active, onPick, zones }: {
  dress: boolean;
  fields: readonly TemplateField[];
  active: string | null;
  onPick: (key: string) => void;
  zones?: FigureStyleZones;
}) {
  const box = useRef<HTMLDivElement>(null);
  const size = useElementSize(box, undefined, true);
  const view = dress ? DRAWN.womens : DRAWN.thobe;
  const scale = Math.min(size.w / view.w, size.h / view.h) || 1;
  // Under this the numbers would sit on each other (the thobe 190px wide, the dress 150).
  const numbered = scale * view.w >= (dress ? 150 : 190);
  const dots = !numbered ? [] : fields.flatMap((f) => {
    const at = numberAt(f, dress);
    if (!at) return [];
    const on = active === f.key;
    return [(
      <g key={f.key} data-drawing-dot={f.key} onClick={() => onPick(f.key)} className="cursor-pointer">
        <circle cx={at.x} cy={at.y} r={(on ? 11 : 9.5) / scale} fill={on ? 'var(--brand, #0F6E96)' : '#fff'} stroke={on ? 'none' : 'var(--seen-ink-900, #1b1f24)'} strokeWidth={1.2 / scale} />
        <text x={at.x} y={at.y + 4 / scale} textAnchor="middle" fontSize={11.5 / scale} fontWeight="700" fill={on ? '#fff' : '#1b1f24'} style={{ pointerEvents: 'none' }}>{f.slot}</text>
      </g>
    )];
  });
  const viewBox = `${view.x} ${view.y} ${view.w} ${view.h}`;
  return (
    <div ref={box} data-fit-drawing="" dir="ltr" className="relative h-full min-h-0 w-full min-w-0 overflow-hidden">
      {dress ? (
        <svg viewBox={viewBox} className="absolute inset-0 h-full w-full text-content-muted" aria-hidden="true"><DressArt />{dots}</svg>
      ) : (
        <ThobeFigureArt viewBox={viewBox} className="absolute inset-0 h-full w-full" dimmed={!!active} styleValues={zones?.values}>
          {zones && <ZoneShapes parts={zones.parts} active={zones.active} onPick={zones.onPick} />}
          <FigureDims activeKey={active} showLeads={false} onPick={onPick}
            items={fields.flatMap((f) => { const g = thobeFieldGeometry(f); return g ? [{ key: f.key, geometry: g, filled: false }] : []; })} />
          {dots}
        </ThobeFigureArt>
      )}
    </div>
  );
}
